"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";

import { capabilitiesFor } from "@/lib/access/departure-groups-access";
import { getCurrentStaffRole } from "@/lib/data/departure-groups/departure-groups";
import { attempt } from "@/lib/data/operations/attempt";
import {
  createItinerary,
  createItineraryDay,
  createItineraryEvent,
  deleteItineraryDay,
  deleteItineraryEvent,
  getItinerary,
  issueVoucher,
  listEventAttendance,
  listVouchersForEvent,
  publishItinerary,
  setAttendance,
  setItineraryEventConfirmed,
  updateVoucherStatus,
  type AttendanceStatus,
  type AttendanceWithPilgrim,
  type CreateEventInput,
  type ItineraryCity,
  type VoucherStatus,
  type VoucherWithPilgrim,
} from "@/lib/data/operations/itinerary-repository";
import { requireUser } from "@/lib/dal";
import { createClient } from "@/lib/supabase/server";

interface ActionResult {
  ok: boolean;
  error?: string;
}

async function db() {
  return createClient(await cookies());
}

async function requireCanManage() {
  await requireUser();
  const { role, name, staffId } = await getCurrentStaffRole();
  const can = capabilitiesFor(role);
  return { ok: can.editGroupDetails, role, name, staffId };
}

function revalidateItinerary(departureGroupId: string) {
  revalidatePath("/itinerary-services");
  revalidatePath(`/itinerary-services/${departureGroupId}`);
}

/** Lazily creates the draft itinerary the first time a group's builder opens. */
export async function ensureItineraryAction(
  departureGroupId: string,
): Promise<ActionResult & { itineraryId?: string }> {
  const { ok } = await requireCanManage();
  if (!ok) return { ok: false, error: "Your role cannot manage itineraries." };

  const supabase = await db();
  const result = await attempt("Could not open the itinerary. Please try again.", async () => {
    const existing = await getItinerary(supabase, departureGroupId);
    return existing ?? (await createItinerary(supabase, departureGroupId));
  });
  if (!result.ok) return result;
  revalidateItinerary(departureGroupId);
  return { ok: true, itineraryId: result.value.id };
}

export async function addItineraryDayAction(input: {
  departureGroupId: string;
  itineraryId: string;
  dayNumber: number;
  city: ItineraryCity;
  title: string;
  date: string | null;
}): Promise<ActionResult> {
  const { ok } = await requireCanManage();
  if (!ok) return { ok: false, error: "Your role cannot manage itineraries." };
  if (!input.title.trim()) return { ok: false, error: "Give the day a title." };

  const supabase = await db();
  const result = await attempt("Could not add the day. Refresh the page and try again.", () =>
    createItineraryDay(supabase, {
      itineraryId: input.itineraryId,
      dayNumber: input.dayNumber,
      city: input.city,
      title: input.title.trim(),
      date: input.date,
    }),
  );
  if (!result.ok) return result;
  revalidateItinerary(input.departureGroupId);
  return { ok: true };
}

export async function removeItineraryDayAction(
  departureGroupId: string,
  dayId: string,
): Promise<ActionResult> {
  const { ok } = await requireCanManage();
  if (!ok) return { ok: false, error: "Your role cannot manage itineraries." };

  const supabase = await db();
  const result = await attempt("Could not delete the day. Please try again.", () => deleteItineraryDay(supabase, dayId));
  if (!result.ok) return result;
  revalidateItinerary(departureGroupId);
  return { ok: true };
}

export async function addItineraryEventAction(input: CreateEventInput): Promise<ActionResult> {
  const { ok } = await requireCanManage();
  if (!ok) return { ok: false, error: "Your role cannot manage itineraries." };
  if (!input.title.trim()) return { ok: false, error: "Give the event a title." };
  if (input.visibleToPilgrims && !input.pilgrimFacingNotes?.trim()) {
    return { ok: false, error: "An event visible to pilgrims needs pilgrim-facing wording." };
  }

  const supabase = await db();
  const result = await attempt("Could not add the event. Please try again.", () => createItineraryEvent(supabase, input));
  if (!result.ok) return result;
  revalidateItinerary(input.departureGroupId);
  return { ok: true };
}

export async function toggleEventConfirmedAction(
  departureGroupId: string,
  eventId: string,
  confirmed: boolean,
): Promise<ActionResult> {
  const { ok } = await requireCanManage();
  if (!ok) return { ok: false, error: "Your role cannot manage itineraries." };

  const supabase = await db();
  const result = await attempt("Could not update the event. Please try again.", () => setItineraryEventConfirmed(supabase, eventId, confirmed));
  if (!result.ok) return result;
  revalidateItinerary(departureGroupId);
  return { ok: true };
}

export async function removeItineraryEventAction(
  departureGroupId: string,
  eventId: string,
): Promise<ActionResult> {
  const { ok } = await requireCanManage();
  if (!ok) return { ok: false, error: "Your role cannot manage itineraries." };

  const supabase = await db();
  const result = await attempt("Could not remove the event. Please try again.", () => deleteItineraryEvent(supabase, eventId));
  if (!result.ok) return result;
  revalidateItinerary(departureGroupId);
  return { ok: true };
}

/**
 * Publishing is the one action a pilgrim portal (future work) would ever
 * treat as "this itinerary is now real" — nothing else in this module
 * changes pilgrim-visible state.
 */
export async function publishItineraryAction(
  departureGroupId: string,
  itineraryId: string,
): Promise<ActionResult> {
  const { ok, name, staffId } = await requireCanManage();
  if (!ok) return { ok: false, error: "Your role cannot publish itineraries." };

  const supabase = await db();
  const result = await attempt("Could not publish the itinerary. Please try again.", () =>
    publishItinerary(supabase, itineraryId, { id: staffId ?? null, name: name ?? "Staff" }),
  );
  if (!result.ok) return result;
  revalidateItinerary(departureGroupId);
  return { ok: true };
}

export async function getEventAttendanceAction(
  departureGroupId: string,
  itineraryEventId: string,
): Promise<ActionResult & { attendance?: AttendanceWithPilgrim[] }> {
  const { ok } = await requireCanManage();
  if (!ok) return { ok: false, error: "Your role cannot view attendance." };

  const supabase = await db();
  const result = await attempt("Could not load attendance. Please try again.", () =>
    listEventAttendance(supabase, departureGroupId, itineraryEventId),
  );
  return result.ok ? { ok: true, attendance: result.value } : result;
}

export async function getEventVouchersAction(
  itineraryEventId: string,
): Promise<ActionResult & { vouchers?: VoucherWithPilgrim[] }> {
  const { ok } = await requireCanManage();
  if (!ok) return { ok: false, error: "Your role cannot view vouchers." };

  const supabase = await db();
  const result = await attempt("Could not load vouchers. Please try again.", () =>
    listVouchersForEvent(supabase, itineraryEventId),
  );
  return result.ok ? { ok: true, vouchers: result.value } : result;
}

export async function setAttendanceAction(
  departureGroupId: string,
  itineraryEventId: string,
  departureGroupPilgrimId: string,
  status: AttendanceStatus,
): Promise<ActionResult> {
  const { ok, name } = await requireCanManage();
  if (!ok) return { ok: false, error: "Your role cannot manage attendance." };

  const supabase = await db();
  const result = await attempt("Could not update attendance. Please try again.", () =>
    setAttendance(supabase, itineraryEventId, departureGroupPilgrimId, status, name ?? "Staff"),
  );
  if (!result.ok) return result;
  revalidateItinerary(departureGroupId);
  return { ok: true };
}

export async function issueVoucherAction(input: {
  departureGroupId: string;
  departureGroupPilgrimId: string;
  itineraryEventId: string | null;
  serviceName: string;
  notes: string | null;
}): Promise<ActionResult> {
  const { ok, name } = await requireCanManage();
  if (!ok) return { ok: false, error: "Your role cannot issue vouchers." };
  if (!input.serviceName.trim()) return { ok: false, error: "Name the service this voucher is for." };

  const supabase = await db();
  const result = await attempt("Could not issue the voucher. Please try again.", () => issueVoucher(supabase, { ...input, issuedByName: name ?? "Staff" }));
  if (!result.ok) return result;
  revalidateItinerary(input.departureGroupId);
  return { ok: true };
}

export async function updateVoucherStatusAction(
  departureGroupId: string,
  voucherId: string,
  status: VoucherStatus,
): Promise<ActionResult> {
  const { ok, name } = await requireCanManage();
  if (!ok) return { ok: false, error: "Your role cannot update this voucher." };

  const supabase = await db();
  const result = await attempt("Could not update the voucher. Please try again.", () => updateVoucherStatus(supabase, voucherId, status, name ?? "Staff"));
  if (!result.ok) return result;
  revalidateItinerary(departureGroupId);
  return { ok: true };
}
