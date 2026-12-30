import type { GroupAgentProposal } from "@/lib/data/departure-groups/departure-groups-agent";

import type { DepartureGroupBlocker, DepartureGroupDetail, DepartureGroupTabId } from "./types";

const APPROVAL_EFFECTS: Record<string, string> = {
  ACCOMMODATION_MARK_CONFIRMED: "Marks this hotel booking confirmed in the CRM.",
  ACCOMMODATION_SET_REFERENCE: "Saves the proposed booking reference and supplier details.",
  ACCOMMODATION_SET_VOUCHER: "Attaches the proposed voucher to this hotel booking.",
  ACCOMMODATION_UPDATE: "Applies the proposed hotel booking details.",
  TRANSPORT_MARK_CONFIRMED: "Marks this transport route confirmed in the CRM.",
  TRANSPORT_SET_REFERENCE: "Saves the proposed reference and supplier on this route.",
  FLIGHT_UPSERT: "Saves the proposed flight details and seat inventory.",
  FLIGHT_RECORD_TICKETING: "Records the proposed PNR and booking reference on the flight.",
  FLIGHT_MARK_TICKETS_ISSUED: "Records issued-ticket status for this sector in the CRM.",
  GROUP_UPDATE_DETAILS: "Applies the proposed changes to this departure.",
  GROUP_UPDATE_PRICING: "Applies the proposed pricing to this departure.",
  GROUP_MARK_READY: "Marks the group ready to depart if all required readiness checks still pass.",
  GROUP_CLOSE_SALES: "Closes this departure to new bookings.",
  DEVIATION_DECIDE: "Records the proposed decision on the traveller's customisation.",
  DEVIATION_MARK_ARRANGED: "Marks the traveller's customisation arranged.",
  ROOMS_GENERATE: "Creates the proposed rooms under this hotel booking.",
  ROOMS_AUTO_ASSIGN: "Runs room assignment for eligible travellers at this hotel.",
  ROOM_SWAP_SUGGESTED: "Moves the named traveller into the proposed room if a bed is still available.",
  BOOKING_SEND_REMINDER: "Records the reminder draft in booking activity for staff to send separately.",
  BOOKING_DOCUMENT_CHASE: "Records the document reminder draft in booking activity for staff to send separately.",
  BOOKING_INCONSISTENCY_REVIEW: "Creates a task to review the booking.",
  DOCUMENT_REWORK_REQUEST_DRAFTED: "Creates an assigned follow-up task containing the draft request for staff to send separately.",
  PAYMENT_PLAN_FLAG_FOR_REVIEW: "Creates a Finance task to review the overdue booking.",
  PAYMENT_REMINDER_SEND: "Marks the payment reminder approved for a separate sending step.",
  PAYMENT_PLAN_RESCHEDULE_DRAFT: "Creates a Finance task with the proposed dates for a staff member to apply.",
};

export function proposalApprovalEffect(proposal: GroupAgentProposal): string {
  return APPROVAL_EFFECTS[proposal.kind] ?? "Applies the proposed changes shown below.";
}

export function proposalDraftMessage(proposal: GroupAgentProposal): string | null {
  const draft = proposal.kind === "DOCUMENT_REWORK_REQUEST_DRAFTED"
    ? proposal.payload.draftMessage
    : proposal.payload.message;
  return typeof draft === "string" ? draft : proposal.draftBody;
}

interface ProposalTarget {
  records: string[];
  matches: (blocker: DepartureGroupBlocker) => boolean;
}

function resolveTarget(proposal: GroupAgentProposal, detail: DepartureGroupDetail): ProposalTarget {
  const { payload, kind } = proposal;
  const exact = (tab: DepartureGroupTabId, id: unknown, label?: string): ProposalTarget => ({
    records: label ? [label] : [],
    matches: (blocker) => Boolean(label) && blocker.tab === tab &&
      typeof id === "string" && blocker.recordIds.includes(id),
  });

  if (typeof payload.bookingId === "string") {
    const booking = detail.bookings.find((record) => record.id === payload.bookingId);
    if (!booking) return { records: [], matches: () => false };
    const travellers = detail.manifest.filter((record) => record.bookingId === booking.id);
    const documentChase = kind === "BOOKING_DOCUMENT_CHASE" ||
      (kind === "BOOKING_SEND_REMINDER" && payload.kind === "DOCUMENT");
    return {
      records: ["Booking " + booking.bookingReference, ...travellers.map((record) => record.fullName)],
      matches: (blocker) => documentChase
        ? blocker.tab === "documents" && travellers.some((record) => blocker.recordIds.includes(record.id))
        : blocker.tab === "payments" && blocker.recordIds.includes(booking.id),
    };
  }

  if (typeof payload.deviationId === "string") {
    const traveller = detail.manifest.find((record) => record.deviations.some((deviation) => deviation.id === payload.deviationId));
    const deviation = traveller?.deviations.find((record) => record.id === payload.deviationId);
    const target = exact("pilgrims", payload.deviationId, traveller && deviation && (traveller.fullName + " · " + deviation.summary));
    if (kind === "ROOM_SWAP_SUGGESTED" && traveller && deviation) {
      const stay = detail.accommodations.find((record) => record.rooms.some((room) => room.id === payload.roomId));
      const room = stay?.rooms.find((record) => record.id === payload.roomId);
      if (room && stay) target.records.push((stay.hotelName || stay.city) + " · Room " + (room.roomNumber ?? room.roomType));
    }
    return target;
  }

  const pilgrimId = payload.pilgrimId;
  if (typeof pilgrimId === "string") {
    const traveller = detail.manifest.find((record) => record.id === pilgrimId);
    return {
      records: traveller ? [traveller.fullName] : [],
      matches: (blocker) => Boolean(traveller) && (payload.documentType === "TICKET"
        ? blocker.tab === "flights" && blocker.deadline?.travellerIds?.includes(pilgrimId) === true
        : blocker.tab === "documents" && blocker.recordIds.includes(pilgrimId)),
    };
  }

  if (typeof payload.accommodationId === "string") {
    const stay = detail.accommodations.find((record) => record.id === payload.accommodationId);
    const rooming = kind === "ROOMS_GENERATE" || kind === "ROOMS_AUTO_ASSIGN";
    if (!stay || !rooming) return exact("hotels", payload.accommodationId, stay?.hotelName || stay?.city);
    return {
      records: [stay.hotelName || stay.city],
      matches: (blocker) => blocker.id === "rooming-incomplete" && detail.manifest.some((traveller) =>
        blocker.recordIds.includes(traveller.id) &&
        !traveller.roomAssignments.some((assignment) => assignment.accommodationId === stay.id)),
    };
  }

  if (typeof payload.transportId === "string") {
    const route = detail.transports.find((record) => record.id === payload.transportId);
    return exact("transport", payload.transportId, route?.routeLabel);
  }

  if (kind.startsWith("FLIGHT_")) {
    const flight = detail.flights.find((record) =>
      typeof payload.flightId === "string" ? record.id === payload.flightId : record.direction === payload.direction);
    if (!flight) return { records: [], matches: () => false };
    const direction = flight.direction === "OUTBOUND" ? "Outbound" : "Return";
    return exact("flights", flight.id, direction + " flight · " + (flight.flightNumber || flight.airline));
  }

  return {
    records: [detail.group.groupName],
    matches: (blocker) => kind === "GROUP_UPDATE_DETAILS" &&
      typeof payload.primaryGuideName === "string" && payload.primaryGuideName.trim().length > 0 &&
      blocker.id === "guide-unassigned",
  };
}

export interface QueueProposal {
  proposal: GroupAgentProposal;
  affectedRecords: string[];
  evidence: { label: string; blocker?: DepartureGroupBlocker }[];
}

/** Match an exact evidence reference first, then a record that the proposal actually updates. */
export function proposalsByBlocker(
  detail: DepartureGroupDetail,
  proposals: GroupAgentProposal[],
): Map<string, QueueProposal[]> {
  const byBlocker = new Map<string, QueueProposal[]>();
  const { blockers } = detail.overview;
  for (const proposal of proposals) {
    if (proposal.status !== "PROPOSED" && proposal.status !== "APPROVED") continue;
    const target = resolveTarget(proposal, detail);
    const evidence = proposal.evidence.map((ref) => {
      const filter = ref.filter;
      const candidates = filter
        ? blockers.filter((blocker) => blocker.tab === ref.tab &&
          (blocker.id === filter || blocker.filter === filter || blocker.recordIds.includes(filter)))
        : [];
      return {
        label: ref.label,
        blocker: candidates.find((blocker) => blocker.id === ref.filter) ??
          candidates.find(target.matches) ?? (candidates.length === 1 ? candidates[0] : undefined),
      };
    });
    const linked = blockers.find((blocker) => proposal.evidence.some((ref) =>
      ref.tab === blocker.tab && ref.filter === blocker.id)) ??
      blockers.find(target.matches) ??
      blockers.find((blocker) => evidence.some((entry) => entry.blocker?.id === blocker.id));
    if (!linked) continue;
    if (!evidence.some((entry) => entry.blocker?.id === linked.id)) {
      evidence.push({ label: linked.message, blocker: linked });
    }
    const entries = byBlocker.get(linked.id) ?? [];
    entries.push({ proposal, affectedRecords: target.records, evidence });
    byBlocker.set(linked.id, entries);
  }
  return byBlocker;
}
