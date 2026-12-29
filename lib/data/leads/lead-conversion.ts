/**
 * What both ways of turning a lead into a booking (from the lead, from an accepted quote) must agree on: the price is read on the server,
 * only one conversion of a lead runs at a time, and an earlier booking for the lead is finished rather than duplicated.
 */

import type { SupabaseClient } from "@supabase/supabase-js";

import { QUOTE_DEPOSIT_RATE } from "@/lib/data/leads/leads";
import type { LeadQuoteRow, LeadRoomPreference } from "@/lib/types/leads";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Db = SupabaseClient<any, any, any>;
/* eslint-enable @typescript-eslint/no-explicit-any */

/** A conversion claim older than this is treated as abandoned (the request that took it died) and may be taken again. */
const CLAIM_TTL_MS = 3 * 60_000;

/** One price per seat, in whole cents, adding up to exactly `total`. */
export function splitAcrossSeats(total: number, seats: number): number[] {
  const cents = Math.round(total * 100);
  const base = Math.floor(cents / seats);
  const extra = cents - base * seats;
  return Array.from({ length: seats }, (_, i) => (base + (i < extra ? 1 : 0)) / 100);
}

export async function findBookingForLead(db: Db, leadId: string): Promise<{ id: string; bookingReference: string } | null> {
  const { data, error } = await db
    .from("departure_group_bookings")
    .select("id, booking_reference")
    .eq("lead_id", leadId)
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return data ? { id: String(data.id), bookingReference: String(data.booking_reference) } : null;
}

export type ConversionClaim = { ok: true; release: () => Promise<void> } | { ok: false; error: string };

/** Compare-and-swap on `leads.converting_at`, so two clicks or two people cannot both create a booking. */
export async function claimLeadForConversion(db: Db, leadId: string): Promise<ConversionClaim> {
  const staleBefore = new Date(Date.now() - CLAIM_TTL_MS).toISOString();
  const { data, error } = await db
    .from("leads")
    .update({ converting_at: new Date().toISOString() })
    .eq("id", leadId)
    .is("booking_id", null)
    .or(`converting_at.is.null,converting_at.lt.${staleBefore}`)
    .select("id");
  // 42703 = the column is not there yet (20270201090000 not applied): convert without a claim rather than not at all.
  if (error && error.code !== "42703") throw error;
  if (!error && (!data || data.length === 0)) {
    return { ok: false, error: "This lead is already being converted. Try again in a moment." };
  }
  return {
    ok: true,
    release: async () => {
      await db.from("leads").update({ converting_at: null }).eq("id", leadId).is("booking_id", null);
    },
  };
}

const GROUP_PRICE_COLUMN = {
  QUAD: "quad_price",
  TRIPLE: "triple_price",
  DOUBLE: "double_price",
  SINGLE: "single_price",
} as const;

export interface ConversionPriceInput {
  departureGroupId: string;
  adults: number;
  children: number;
  roomPreference: LeadRoomPreference | "OTHER";
  /** Every quote of the lead. */
  quotes: readonly LeadQuoteRow[];
}

export type ConversionPrice =
  | { ok: true; totalLkr: number; depositLkr: number; quote: LeadQuoteRow | null }
  | { ok: false; error: string };

/** The newest accepted quote not yet booked wins; with none, the departure group's current price for the room type. */
export async function priceLeadConversion(db: Db, input: ConversionPriceInput): Promise<ConversionPrice> {
  const seats = input.adults + input.children;
  const quote = input.quotes
    .filter((entry) => entry.status === "ACCEPTED" && !entry.booking_id)
    .sort((a, b) => b.created_at.localeCompare(a.created_at))[0];

  if (quote) {
    if (quote.adults !== input.adults || quote.children !== input.children) {
      return { ok: false, error: `Accepted quote ${quote.reference} is for a different number of travellers. Draft a revision first.` };
    }
    if (quote.departure_group_id && quote.departure_group_id !== input.departureGroupId) {
      return { ok: false, error: `Accepted quote ${quote.reference} is for a different departure group.` };
    }
    return { ok: true, totalLkr: Number(quote.total_lkr), depositLkr: Number(quote.deposit_lkr), quote };
  }

  const room = input.roomPreference === "UNDECIDED" ? "TRIPLE" : input.roomPreference;
  if (room === "OTHER") return { ok: false, error: "Choose a room type, or accept a quote, before converting." };
  const column = GROUP_PRICE_COLUMN[room];
  const { data, error } = await db
    .from("departure_group_pricing")
    .select("quad_price, triple_price, double_price, single_price")
    .eq("departure_group_id", input.departureGroupId)
    .maybeSingle();
  if (error) throw error;
  const price = Number((data as Record<string, number | null> | null)?.[column] ?? 0);
  if (!(price > 0)) {
    return { ok: false, error: `This departure group has no ${room.toLowerCase()} room price. Set it on the group first.` };
  }
  return { ok: true, totalLkr: price * seats, depositLkr: Math.round(price * QUOTE_DEPOSIT_RATE) * seats, quote: null };
}
