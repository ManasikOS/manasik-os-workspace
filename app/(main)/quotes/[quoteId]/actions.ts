"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";

import { capabilitiesForQuotes } from "@/lib/access/quotes-access";
import { loadQuotePack } from "@/lib/agent/kernel/proposals/quote-pack";
import { explainQuoteRisk } from "@/lib/ai/surfaces/quotes/workflows";
import { createGroupBooking, getCurrentStaffRole } from "@/lib/data/departure-groups/departure-groups";
import { claimLeadForConversion, findBookingForLead, splitAcrossSeats } from "@/lib/data/leads/lead-conversion";
import { getLeadActor } from "@/lib/data/leads/leads-actor";
import {
  cancelQuoteInStore,
  createQuoteRevisionInStore,
  extendQuoteValidityInStore,
  linkQuoteToBookingInStore,
  markLeadBookedInStore,
  updateQuoteStatusInStore,
  type MutationOutcome,
} from "@/lib/data/leads/leads";
import {
  changeOneLead,
  loadLeadStore,
} from "@/lib/data/leads/leads-repository";
import type { QuoteStatus } from "@/lib/copilot/sales/types";
import { requireUser } from "@/lib/dal";
import { createClient } from "@/lib/supabase/server";

async function db() {
  return createClient(await cookies());
}

/** Changes one quote through the version-checked single-lead write, so a colleague's decision is never overwritten. */
async function changeQuote<T extends MutationOutcome>(
  quoteId: string,
  mutate: (store: Awaited<ReturnType<typeof loadLeadStore>>, actorName: string) => T,
): Promise<T | MutationOutcome> {
  const supabase = await db();
  const { name } = await getCurrentStaffRole();
  const { data, error } = await supabase.from("lead_quotes").select("lead_id").eq("id", quoteId).maybeSingle();
  if (error) throw error;
  if (!data) return { ok: false, error: "That quote no longer exists." };
  return changeOneLead(supabase, String(data.lead_id), (store) => mutate(store, name ?? "Staff"), { collections: ["quotes"] });
}

function revalidateQuote(quoteId: string) {
  revalidatePath("/quotes");
  revalidatePath(`/quotes/${quoteId}`);
  revalidatePath("/leads");
}

export async function updateQuoteStatusFromDetailAction(input: { quoteId: string; status: QuoteStatus }): Promise<MutationOutcome> {
  await requireUser();
  const { role } = await getCurrentStaffRole();
  const can = capabilitiesForQuotes(role);
  if (input.status === "ACCEPTED" && !can.acceptOnBehalf) return { ok: false, error: "Your role cannot accept a quote on the customer's behalf." };
  if (input.status === "DECLINED" && !can.rejectQuote) return { ok: false, error: "Your role cannot reject a quote." };
  if (input.status === "SENT" && !can.sendQuote) return { ok: false, error: "Your role cannot send quotes." };
  if (!can.editQuote && input.status !== "ACCEPTED" && input.status !== "DECLINED") {
    return { ok: false, error: "Your role cannot change this quote's status." };
  }

  // Releasing a quote that waits for discount approval is an approver's decision — the same capability the copilot uses to skip approval.
  const { can: leadCan, staffId } = await getLeadActor();
  const result = await changeQuote(input.quoteId, (store, actorName) =>
    updateQuoteStatusInStore(
      store,
      {
        quoteId: input.quoteId,
        status: input.status,
        actorName,
        approval: leadCan.applyUnrestrictedDiscount ? { approvedById: staffId, approvedByName: actorName } : undefined,
      },
      new Date().toISOString(),
    ),
  );
  if (result.ok) revalidateQuote(input.quoteId);
  return result;
}

export interface CreateRevisionResult extends MutationOutcome {
  quoteId?: string;
}

export async function createQuoteRevisionAction(sourceQuoteId: string): Promise<CreateRevisionResult> {
  await requireUser();
  const { role } = await getCurrentStaffRole();
  if (!capabilitiesForQuotes(role).createQuote) return { ok: false, error: "Your role cannot draft a quote revision." };

  const result: CreateRevisionResult = await changeQuote(sourceQuoteId, (store, actorName) =>
    createQuoteRevisionInStore(store, { sourceQuoteId, actorName }, new Date().toISOString()),
  );
  if (result.ok) revalidateQuote(sourceQuoteId);
  return result;
}

export async function cancelQuoteAction(input: { quoteId: string; reason: string }): Promise<MutationOutcome> {
  await requireUser();
  const { role } = await getCurrentStaffRole();
  if (!capabilitiesForQuotes(role).editQuote) return { ok: false, error: "Your role cannot cancel a quote." };
  if (!input.reason.trim()) return { ok: false, error: "A reason is required to cancel a quote." };

  const result = await changeQuote(input.quoteId, (store, actorName) =>
    cancelQuoteInStore(store, { quoteId: input.quoteId, reason: input.reason.trim(), actorName }, new Date().toISOString()),
  );
  if (result.ok) revalidateQuote(input.quoteId);
  return result;
}

export async function extendQuoteValidityAction(input: { quoteId: string; days: number }): Promise<MutationOutcome> {
  await requireUser();
  const { role } = await getCurrentStaffRole();
  if (!capabilitiesForQuotes(role).sendQuote) return { ok: false, error: "Your role cannot extend a quote's validity." };

  const result = await changeQuote(input.quoteId, (store, actorName) =>
    extendQuoteValidityInStore(store, { quoteId: input.quoteId, days: input.days, actorName }, new Date().toISOString()),
  );
  if (result.ok) revalidateQuote(input.quoteId);
  return result;
}

export interface ExplainQuoteRiskResult {
  ok: boolean;
  summary?: string;
  error?: string;
}

export async function explainQuoteRiskAction(quoteId: string): Promise<ExplainQuoteRiskResult> {
  await requireUser();
  const { role, agencyId } = await getCurrentStaffRole();
  if (!capabilitiesForQuotes(role).viewModule) return { ok: false, error: "Not permitted." };
  if (!agencyId) return { ok: false, error: "No agency on this account." };

  const supabase = await db();
  const pack = await loadQuotePack(quoteId, agencyId, supabase);
  if (!pack) return { ok: false, error: "That quote no longer exists." };

  const result = await explainQuoteRisk(pack, agencyId, supabase);
  if (!result.value) return { ok: false, error: result.note ?? "Could not generate an explanation." };
  return { ok: true, summary: result.value.summary };
}

export interface ConvertQuoteToBookingResult extends MutationOutcome {
  bookingId?: string;
  bookingReference?: string;
}

/**
 * "Accept → booking without re-entry" — plan §4.4 gap 8. Reads every
 * traveller/price figure from the quote's own snapshot (never re-typed by a
 * human), calls the same `createGroupBooking` mutator the lead-based
 * convert flow uses, then links the quote to the new booking. Idempotent:
 * a quote that already has `booking_id` set returns that booking instead
 * of creating a second one. The booking total equals the quote total.
 */
export async function convertQuoteToBookingAction(input: {
  quoteId: string;
  primaryContactName: string;
  primaryContactPhone: string;
}): Promise<ConvertQuoteToBookingResult> {
  await requireUser();
  const { role, name } = await getCurrentStaffRole();
  if (!capabilitiesForQuotes(role).convertToBooking) {
    return { ok: false, error: "Your role cannot convert quotes to bookings." };
  }

  const supabase = await db();
  const store = await loadLeadStore(supabase, { only: ["leads", "quotes"] });
  const quote = store.quotes.find((q) => q.id === input.quoteId);
  if (!quote) return { ok: false, error: "That quote no longer exists." };

  if (quote.booking_id) {
    const { data: existingBooking } = await supabase
      .from("departure_group_bookings")
      .select("booking_reference")
      .eq("id", quote.booking_id)
      .maybeSingle();
    return { ok: true, bookingId: quote.booking_id, bookingReference: existingBooking?.booking_reference ?? undefined };
  }

  if (quote.status !== "ACCEPTED") return { ok: false, error: "Only an accepted quote can be converted to a booking." };
  if (!quote.departure_group_id) return { ok: false, error: "This quote has no departure group selected." };
  const travellerCount = quote.adults + quote.children;
  if (travellerCount < 1) return { ok: false, error: "This quote has no travellers." };

  const lead = store.leads.find((entry) => entry.id === quote.lead_id);
  if (!lead) return { ok: false, error: "That lead no longer exists." };
  if (lead.booking_id) return { ok: false, error: "This lead is already linked to a booking." };

  const actorName = name ?? "Staff";
  const link = async (bookingId: string, bookingReference: string): Promise<ConvertQuoteToBookingResult> => {
    const linked = await changeOneLead(
      supabase,
      quote.lead_id,
      (fresh) => {
        const nowIso = new Date().toISOString();
        const linkOutcome = linkQuoteToBookingInStore(fresh, { quoteId: input.quoteId, bookingId, actorName }, nowIso);
        if (!linkOutcome.ok) return linkOutcome;
        return markLeadBookedInStore(fresh, { leadId: quote.lead_id, bookingId, bookingReference, actorName }, nowIso);
      },
      { collections: ["quotes"] },
    );
    if (!linked.ok) {
      return {
        ok: false,
        error: `Booking ${bookingReference} was created but could not be linked. Press Convert again to finish linking it.`,
      };
    }
    revalidateQuote(input.quoteId);
    revalidatePath("/departure-groups");
    return { ok: true, bookingId, bookingReference };
  };

  const existing = await findBookingForLead(supabase, quote.lead_id);
  if (existing) return link(existing.id, existing.bookingReference);

  const claim = await claimLeadForConversion(supabase, quote.lead_id);
  if (!claim.ok) return claim;

  try {
    const seatPrices = splitAcrossSeats(quote.total_lkr, travellerCount);
    const bookingOutcome = await createGroupBooking({
      departureGroupId: quote.departure_group_id,
      leadId: quote.lead_id,
      bookingReference: `QT-${quote.reference.replace(/^QT-/, "")}`,
      bookingStatus: "DEPOSIT_PENDING",
      primaryContactName: input.primaryContactName,
      primaryContactPhone: input.primaryContactPhone,
      travellerCount,
      roomOccupancyPreference: quote.room_preference === "UNDECIDED" ? "TRIPLE" : quote.room_preference,
      packagePricePerPerson: quote.total_lkr / travellerCount,
      travellers: seatPrices.map((pricePerPerson) => ({ fullName: "", pricePerPerson })),
      amountPaid: 0,
    });
    if (!bookingOutcome.ok) {
      await claim.release();
      return bookingOutcome;
    }

    const result = await link(bookingOutcome.result.bookingId, bookingOutcome.result.bookingReference);
    if (!result.ok) await claim.release();
    return result;
  } catch (cause) {
    await claim.release();
    throw cause;
  }
}
