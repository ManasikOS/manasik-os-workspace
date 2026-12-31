import { describe, expect, it } from "vitest";

import type { GroupAgentProposal } from "@/lib/data/departure-groups/departure-groups-agent";

import { proposalApprovalEffect, proposalDraftMessage, proposalsByBlocker } from "./queue-proposals";
import type { DepartureGroupBlocker, DepartureGroupDetail } from "./types";

function blocker(id: string, tab: DepartureGroupBlocker["tab"], recordIds: string[]): DepartureGroupBlocker {
  return {
    id, tab, recordIds, message: "Open issue " + id, severity: "CRITICAL",
    actionLabel: "Open records", affectedCount: recordIds.length, owner: null,
    dueAt: null, urgencyAt: 0, urgency: "UPCOMING",
  };
}

function proposal(overrides: Partial<GroupAgentProposal> = {}): GroupAgentProposal {
  return {
    id: "proposal", title: "Review proposed change", rationale: "Source records need review",
    kind: "FLIGHT_RECORD_TICKETING", status: "PROPOSED", risk: "HIGH",
    requiredCapability: "manageFlights", humanDiff: [], evidence: [], payload: {},
    createdAt: "2026-12-01T00:00:00Z", expiresAt: "2026-12-02T00:00:00Z",
    draftBody: null, decidedAt: null, decidedByName: null, decisionNote: null, executionError: null,
    ...overrides,
  };
}

const outbound = blocker("ticketing-outbound", "flights", ["outbound"]);
const returning = blocker("ticketing-return", "flights", ["return"]);
const paying = blocker("payments-overdue", "payments", ["booking-a", "booking-b"]);
const visa = { ...blocker("visa-pending", "documents", ["pilgrim-a"]), filter: "visa-queue" };
const detail = {
  group: { groupName: "December departure" },
  overview: { blockers: [outbound, returning, paying, visa] },
  flights: [
    { id: "outbound", direction: "OUTBOUND", flightNumber: "UL101" },
    { id: "return", direction: "RETURN", flightNumber: "UL102" },
  ],
  bookings: [{ id: "booking-b", bookingReference: "B-02" }],
  manifest: [{ id: "pilgrim-a", bookingId: "booking-b", fullName: "Example traveller", deviations: [] }],
  transports: [],
  accommodations: [],
} as unknown as DepartureGroupDetail;

describe("Copilot proposals in the departure action queue", () => {
  it("matches the exact flight record rather than the first blocker in Flights", () => {
    const suggested = proposal({
      payload: { flightId: "return" },
      evidence: [{ tab: "flights", label: "Flight booking reviewed" }],
    });
    const entries = proposalsByBlocker(detail, [suggested]);

    expect([...entries.keys()]).toEqual(["ticketing-return"]);
    expect(entries.get("ticketing-return")?.[0]).toMatchObject({
      affectedRecords: ["Return flight · UL102"],
      evidence: [
        { label: "Flight booking reviewed" },
        { label: returning.message, blocker: { id: returning.id } },
      ],
    });
  });

  it("anchors to a verified explicit blocker reference and retains secondary evidence without duplicating the card", () => {
    const suggested = proposal({
      kind: "GROUP_MARK_READY",
      evidence: [
        { tab: "flights", label: "Return ticketing", filter: returning.id },
        { tab: "documents", label: "Visa queue", filter: "visa-queue" },
      ],
    });
    const entries = proposalsByBlocker(detail, [suggested]);

    expect([...entries.keys()]).toEqual([returning.id]);
    expect(entries.get(returning.id)?.[0].evidence.map((entry) => entry.blocker?.id))
      .toEqual([returning.id, visa.id]);
  });

  it("matches booking-scoped proposals to the relevant booking or document cohort", () => {
    const reminder = proposal({
      id: "reminder", kind: "BOOKING_SEND_REMINDER",
      payload: { bookingId: "booking-b", kind: "PAYMENT", message: "Payment follow-up draft" },
      draftBody: "Earlier wording from the review",
    });
    const documentChase = proposal({
      id: "document-chase", kind: "BOOKING_DOCUMENT_CHASE",
      payload: { bookingId: "booking-b", message: "Document follow-up draft" },
    });
    const entries = proposalsByBlocker(detail, [reminder, documentChase]);

    expect(entries.get(paying.id)?.[0]).toMatchObject({
      proposal: { id: reminder.id },
      affectedRecords: ["Booking B-02", "Example traveller"],
    });
    expect(entries.get(visa.id)?.[0].proposal.id).toBe(documentChase.id);
    expect(proposalApprovalEffect(reminder)).toContain("staff to send separately");
    expect(proposalDraftMessage(reminder)).toBe("Payment follow-up draft");
  });

  it("does not infer a match from a tab, an unknown record, a mismatched tab, or a closed proposal", () => {
    const entries = proposalsByBlocker(detail, [
      proposal({ evidence: [{ tab: "flights", label: "Flight status" }] }),
      proposal({ payload: { flightId: "missing-flight" } }),
      proposal({ evidence: [{ tab: "payments", label: "Wrong tab", filter: returning.id }] }),
      proposal({ status: "REJECTED", payload: { flightId: "return" } }),
    ]);

    expect(entries.size).toBe(0);
  });
});
