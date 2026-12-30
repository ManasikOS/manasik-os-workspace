import { describe, expect, it } from "vitest";

import { updateGroupDetailsSchema } from "@/lib/validations/departure-groups";

import { buildDepartureGroupForecasts } from "./departure-groups-forecasts";
import { updateGroupDetailsInStore } from "./departure-groups-lifecycle";
import { NOW, operationalFixture } from "./departure-groups-phase-a-fixtures";

const now = Date.parse(NOW);
const daysAgo = (days: number) => new Date(now - days * 86_400_000).toISOString();

describe("departure forecasts", () => {
  it("projects confirmed travellers from recent confirmations and caps the range at capacity", () => {
    const { group, booking } = operationalFixture();
    group.created_at = daysAgo(30);
    group.minimum_size_decision_date = "2026-09-29";
    group.minimum_group_size = 12;
    group.capacity = 12;
    const confirmed = [1, 4, 8, 11, 15, 18, 22, 25].map((days, index) => ({
      ...booking,
      id: "confirmed-" + index,
      booked_at: daysAgo(29),
      confirmed_at: daysAgo(days),
    }));
    const bookings = [
      ...confirmed,
      { ...booking, id: "held", booking_status: "HELD" as const, traveller_count: 2 },
      { ...booking, id: "pending", booking_status: "DEPOSIT_PENDING" as const },
      { ...booking, id: "waitlisted", booking_status: "WAITLIST" as const, confirmed_at: daysAgo(1) },
      { ...booking, id: "cancelled", booking_status: "CANCELLED" as const, confirmed_at: daysAgo(1) },
    ];

    const result = buildDepartureGroupForecasts(group, bookings, [], new Map(), [], now);

    expect(result?.asOf).toBe(NOW);
    expect(result?.minimumSize).toMatchObject({
      current: 8,
      target: 12,
      heldOrPending: 3,
      cutoffAt: "2026-09-29T18:29:59.999Z",
      status: "UNCERTAIN",
      observations: { weeklyCounts: [2, 2, 2, 2], eventCount: 8, latestAt: daysAgo(1) },
      projection: { slow: 10, typical: 12, fast: 12, uncertainty: "MODERATE" },
    });
    group.departure_date = "2026-11-01";
    group.minimum_size_decision_date = "2026-10-31";
    expect(buildDepartureGroupForecasts(group, bookings, [], new Map(), [], now)?.minimumSize)
      .toMatchObject({ status: "UNCERTAIN", projection: { uncertainty: "HIGH" } });
  });

  it("leaves the minimum-size projection empty when dates, history, or open sales are missing", () => {
    const { group, booking } = operationalFixture();
    group.created_at = daysAgo(5);
    group.minimum_group_size = 2;
    const build = () => buildDepartureGroupForecasts(group, [booking], [], new Map(), [], now)?.minimumSize;

    expect(build()).toMatchObject({ status: "NO_CUTOFF", projection: null });
    group.minimum_size_decision_date = "2026-09-22";
    expect(build()).toMatchObject({
      status: "INSUFFICIENT_HISTORY", projection: null, observations: { weeklyCounts: [], eventCount: 0 },
    });
    group.sales_status = "SALES_CLOSED";
    expect(build()).toMatchObject({ status: "SALES_PAUSED", projection: null });
    group.minimum_size_decision_date = "2026-09-12";
    group.minimum_group_size = 1;
    expect(build()).toMatchObject({ status: "CUTOFF_PASSED", projection: null, current: 1, target: 1 });
  });

  it("uses stored required-item completions for pace and checks live blockers against the outbound cutoff", () => {
    const { group, data, readiness } = operationalFixture();
    group.created_at = daysAgo(25);
    group.departure_date = "2026-09-29";
    const outbound = data.flights[0];
    outbound.departure_at = "2026-09-29T12:00:00Z";
    const persisted = new Map([
      ["done-1", daysAgo(16)], ["done-2", daysAgo(9)], ["done-3", daysAgo(2)],
      ["reopened", daysAgo(1)], ["optional", daysAgo(1)],
    ]);
    const items = [
      ...[1, 2, 3].map((index) => ({ ...readiness, id: "done-" + index, status: "COMPLETE" as const })),
      { ...readiness, id: "current-derived", status: "COMPLETE" as const, completed_at: NOW },
      { ...readiness, id: "reopened", status: "BLOCKED" as const, due_at: daysAgo(1) },
      { ...readiness, id: "late", due_at: "2026-09-30T12:00:00Z" },
      { ...readiness, id: "optional", required: false, status: "COMPLETE" as const },
      { ...readiness, id: "waived", status: "NOT_REQUIRED" as const },
    ];
    const result = buildDepartureGroupForecasts(group, [], items, persisted, data.flights, now)?.readiness;

    expect(result).toMatchObject({
      current: 4, target: 6, usesOutboundTime: true, cutoffAt: "2026-09-29T12:00:00.000Z", status: "AT_RISK",
      blocked: 1, overdue: 1, dueAfterCutoff: 1, unscheduled: 0,
      observations: { weeklyCounts: [1, 1, 1], eventCount: 3, missingDates: 1, latestAt: daysAgo(2) },
      projection: { slow: 5, typical: 6, fast: 6, uncertainty: "HIGH" },
    });
  });

  it("uses the start of the local departure day when there is no active outbound flight", () => {
    const { group, data, readiness } = operationalFixture();
    data.flights[0].status = "CANCELLED";
    const result = buildDepartureGroupForecasts(group, [], [readiness], new Map(), data.flights, now);
    expect(result?.readiness).toMatchObject({
      usesOutboundTime: false,
      cutoffAt: "2026-10-14T18:30:00.000Z",
      status: "INSUFFICIENT_HISTORY",
      unscheduled: 1,
    });
  });

  it("keeps the earlier cutoff when flight and group departure dates disagree", () => {
    const { group, data, readiness } = operationalFixture();
    data.flights[0].departure_at = "2026-10-17T10:00:00Z";
    const build = () => buildDepartureGroupForecasts(group, [], [readiness], new Map(), data.flights, now)?.readiness;
    expect(build()).toMatchObject({
      usesOutboundTime: false,
      outboundDateMismatch: true,
      cutoffAt: "2026-10-14T18:30:00.000Z",
    });
    data.flights[0].departure_at = "2026-10-13T10:00:00Z";
    expect(build()).toMatchObject({
      usesOutboundTime: true,
      outboundDateMismatch: true,
      cutoffAt: "2026-10-13T10:00:00.000Z",
    });
  });

  it("validates, stores and clears the decision date and protects it during a departure change", () => {
    const { group, data, actor } = operationalFixture();
    const groupId = group.id;
    expect(updateGroupDetailsSchema.safeParse({ groupId, minimumSizeDecisionDate: "2026-09-31" }).success).toBe(false);
    expect(updateGroupDetailsInStore(data, { groupId, minimumSizeDecisionDate: group.departure_date }, actor, NOW).ok).toBe(false);
    expect(updateGroupDetailsInStore(data, { groupId, minimumSizeDecisionDate: "2026-10-10" }, actor, NOW).ok).toBe(true);
    expect(group.minimum_size_decision_date).toBe("2026-10-10");
    expect(updateGroupDetailsInStore(data, { groupId, departureDate: "2026-10-09" }, actor, NOW).ok).toBe(false);
    expect(updateGroupDetailsInStore(data, { groupId, departureDate: "2026-10-09", minimumSizeDecisionDate: null }, actor, NOW).ok).toBe(true);
    expect(group.minimum_size_decision_date).toBeNull();
  });
});
