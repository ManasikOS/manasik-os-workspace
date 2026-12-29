import { describe, expect, it, vi } from "vitest";

import type { LeadQuoteRow } from "@/lib/types/leads";

import { claimLeadForConversion, priceLeadConversion, splitAcrossSeats } from "./lead-conversion";

type Db = Parameters<typeof priceLeadConversion>[0];

function pricingDb(row: Record<string, number | null> | null) {
  const query = { select: () => query, eq: () => query, maybeSingle: async () => ({ data: row, error: null }) };
  return { from: () => query } as unknown as Db;
}

const accepted = {
  id: "q1",
  reference: "QT-1",
  status: "ACCEPTED",
  booking_id: null,
  created_at: "2027-01-01T00:00:00Z",
  adults: 2,
  children: 1,
  departure_group_id: "g1",
  total_lkr: 1_000_000,
  deposit_lkr: 200_000,
} as LeadQuoteRow;

const base = { departureGroupId: "g1", adults: 2, children: 1, roomPreference: "TRIPLE" as const };

describe("splitAcrossSeats", () => {
  it("adds up to the quoted total to the cent", () => {
    const seats = splitAcrossSeats(1_000_000, 3);
    expect(seats).toHaveLength(3);
    expect(seats.reduce((sum, value) => sum + Math.round(value * 100), 0)).toBe(100_000_000);
  });
});

describe("priceLeadConversion", () => {
  it("uses the accepted quote's total, discount and all", async () => {
    const price = await priceLeadConversion(pricingDb({ triple_price: 999 }), { ...base, quotes: [accepted] });
    expect(price).toMatchObject({ ok: true, totalLkr: 1_000_000, depositLkr: 200_000 });
  });

  it("refuses when the accepted quote is for another party size or group", async () => {
    expect((await priceLeadConversion(pricingDb(null), { ...base, children: 0, quotes: [accepted] })).ok).toBe(false);
    expect((await priceLeadConversion(pricingDb(null), { ...base, departureGroupId: "g2", quotes: [accepted] })).ok).toBe(false);
  });

  it("falls back to the group's room price, and refuses when there is none", async () => {
    expect(await priceLeadConversion(pricingDb({ triple_price: 500_000 }), { ...base, quotes: [] })).toMatchObject({ ok: true, totalLkr: 1_500_000 });
    expect((await priceLeadConversion(pricingDb({ triple_price: null }), { ...base, quotes: [] })).ok).toBe(false);
  });
});

describe("claimLeadForConversion", () => {
  it("refuses when someone else holds the claim", async () => {
    const query = { update: () => query, eq: () => query, is: () => query, or: () => query, select: vi.fn(async () => ({ data: [], error: null })) };
    const claim = await claimLeadForConversion({ from: () => query } as unknown as Db, "lead-1");
    expect(claim.ok).toBe(false);
  });
});
