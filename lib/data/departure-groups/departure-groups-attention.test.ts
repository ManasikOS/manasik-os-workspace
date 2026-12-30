import { describe, expect, it } from "vitest";

import { blockerUrgencyLabel, departureBlockerHref, findDepartureBlocker } from "@/app/(main)/departure-groups/attention";
import type { DepartureGroupListItem } from "@/app/(main)/departure-groups/types";
import { applySavedView, sortGroups } from "@/app/(main)/departure-groups/utils";

import { bookingFixture, NOW, operationalFixture } from "./departure-groups-phase-a-fixtures";
import { buildBlockers } from "./departure-groups";

describe("departure attention", () => {
  it("ranks real deadlines and keeps exact targets for every issue", () => {
    const { group, data, pilgrim, booking, readiness } = operationalFixture();
    booking.next_due_at = "2026-09-15T10:00:00Z";
    const flightDue = "2026-09-16T10:00:00Z";
    data.flights[1].ticketing_deadline = flightDue;
    data.accommodations[0].status = "REQUESTED";
    pilgrim.visa_status = "REJECTED";
    readiness.due_at = "2026-09-17T11:00:00Z";
    data.readinessItems.push({
      ...readiness,
      id: "manifest",
      label: "Manifest sign-off",
      auto_source: null,
      due_at: "2026-09-16T14:00:00Z",
    });

    const blockers = buildBlockers(group, data, data.readinessItems, data.pilgrims, Date.parse(NOW));

    expect(blockers.slice(0, 3).map((blocker) => blocker.id)).toEqual([
      "payments-overdue", "ticketing-flight-RETURN", "readiness-manifest",
    ]);
    expect(blockers.length).toBeGreaterThan(5);
    expect(blockers.find((blocker) => blocker.id === "rooming-incomplete"))
      .toMatchObject({ recordIds: [pilgrim.id], dueAt: readiness.due_at });
    expect(blockers.find((blocker) => blocker.id === "visa-refused")?.recordIds).toEqual([pilgrim.id]);
    expect(blockers.some((blocker) => blocker.id === "visa-pending")).toBe(false);
    expect(blockers.some((blocker) => blocker.id === "readiness-rooming")).toBe(false);

    const url = new URL(departureBlockerHref(group.id, blockers[1]), "https://crm.example");
    const id = url.searchParams.get("blocker");
    expect(url.searchParams.get("tab")).toBe("flights");
    expect(findDepartureBlocker(blockers, "flights", id)).toMatchObject({
      recordIds: [data.flights[1].id],
      dueAt: flightDue,
    });
    expect(findDepartureBlocker(blockers, "readiness", id)).toBeUndefined();
    expect(findDepartureBlocker([], "flights", id)).toBeUndefined();
  });

  it("excludes cancelled, waitlisted, and other-group records from affected records", () => {
    const confirmed = bookingFixture();
    const waitlist = bookingFixture({ status: "WAITLIST" });
    const cancelled = bookingFixture();
    cancelled.booking.booking_status = "CANCELLED";
    const foreign = bookingFixture({ tenant: "b" });
    for (const fixture of [confirmed, waitlist, cancelled, foreign]) {
      fixture.booking.next_due_at = "2026-09-14T10:00:00Z";
    }

    const bookings = [confirmed, waitlist, cancelled, foreign].map((fixture) => fixture.booking);
    const pilgrims = [confirmed, waitlist, cancelled, foreign].flatMap((fixture) => fixture.data.pilgrims);
    const store = { ...confirmed.data, bookings, pilgrims };
    const blockers = buildBlockers(confirmed.group, store, [], pilgrims, Date.parse(NOW));

    expect(blockers.find((blocker) => blocker.id === "payments-overdue")?.recordIds)
      .toEqual([confirmed.booking.id]);
    expect(blockers.find((blocker) => blocker.id === "passport-validity")?.recordIds)
      .toEqual([confirmed.data.pilgrims[0].id]);
  });

  it("surfaces an approaching and a missed minimum-size decision date", () => {
    const { group, data, booking } = operationalFixture();
    group.minimum_group_size = booking.traveller_count + 1;
    const decision = (date: string | null) => {
      group.minimum_size_decision_date = date;
      return buildBlockers(group, data, [], data.pilgrims, Date.parse(NOW))
        .find((blocker) => blocker.id === "minimum-size-decision");
    };
    const day = (offset: number) => new Date(Date.parse(NOW) + offset * 86_400_000).toISOString().slice(0, 10);

    expect(decision(null)).toBeUndefined();
    expect(decision(day(30))).toBeUndefined();
    expect(decision(day(4))?.urgency).toBe("EARLY_WARNING");
    expect(decision(day(-2))).toMatchObject({ urgency: "OVERDUE", affectedCount: expect.any(Number) });
    group.minimum_group_size = 0;
    expect(decision(day(-2))).toBeUndefined();
  });

  it("limits the Needs attention view to active groups with actionable issues", () => {
    const fixture = operationalFixture();
    fixture.booking.next_due_at = "2026-09-14T10:00:00Z";
    const blockers = buildBlockers(fixture.group, fixture.data, [], fixture.data.pilgrims, Date.parse(NOW));
    const overdue = blockers.find((blocker) => blocker.id === "payments-overdue");
    const upcoming = blockers.find((blocker) => blocker.id === "visa-pending");
    const base = { groupStatus: "PREPARING", archived: false, departureDate: "2026-10-15" } as DepartureGroupListItem;
    const groups = [
      { ...base, id: "upcoming", primaryAction: upcoming },
      { ...base, id: "overdue", primaryAction: overdue },
      { ...base, id: "completed", groupStatus: "COMPLETED" as const, primaryAction: overdue },
      { ...base, id: "archived", archived: true, primaryAction: overdue },
      { ...base, id: "clear" },
    ];
    const filtered = applySavedView(groups, "Needs attention", []);

    expect(sortGroups(filtered, { field: "attention", direction: "asc" }).map((group) => group.id))
      .toEqual(["overdue", "upcoming"]);
  });

  it("warns a week ahead of ticketing and distinguishes the outbound and return traveller scopes", () => {
    const { group, data, pilgrim } = operationalFixture();
    const cutoff = "2026-09-22T12:00:00.000Z";
    const [outbound, returnFlight] = data.flights;
    outbound.ticketing_deadline = cutoff;
    outbound.pnr = null;
    returnFlight.ticketing_deadline = cutoff;
    pilgrim.flight_status = "NAME_MISMATCH";
    data.pilgrims.push(
      { ...pilgrim, id: "issued", flight_status: "TICKETED" },
      { ...pilgrim, id: "own-flight", excluded_from_group_flight: true },
    );

    const blockers = buildBlockers(group, data, [], data.pilgrims, Date.parse(NOW));
    const outgoing = blockers.find((blocker) => blocker.id === "ticketing-flight-OUTBOUND")!;
    expect(blockerUrgencyLabel(outgoing)).toBe("Due within 7 days");
    expect(outgoing).toMatchObject({
      recordIds: [outbound.id],
      dueAt: cutoff,
      affectedCount: 1,
      deadline: { travellerIds: [pilgrim.id], source: "Airline ticketing cutoff" },
    });
    expect(outgoing.deadline?.nextStep).toMatch(/record its PNR.*Resolve 1/);
    expect(blockers.find((blocker) => blocker.id === "ticketing-flight-RETURN")?.deadline)
      .toMatchObject({ travellerIds: [pilgrim.id, "issued"] });

    outbound.ticketing_deadline = "2026-09-22T12:00:00.001Z";
    returnFlight.status = "TICKETED";
    expect(buildBlockers(group, data, [], data.pilgrims, Date.parse(NOW))
      .filter((blocker) => blocker.tab === "flights")).toEqual([]);
  });

  it("uses visa batch submission and checklist approval as distinct cutoffs", () => {
    const { group, data, pilgrim, readiness } = operationalFixture();
    pilgrim.visa_status = "READY_TO_SUBMIT";
    pilgrim.visa_batch_id = "batch";
    data.pilgrims.push(
      { ...pilgrim, id: "missing-docs", visa_status: "DOCUMENTS_PENDING" },
      { ...pilgrim, id: "lodged", visa_status: "SUBMITTED" },
      { ...pilgrim, id: "approved", visa_status: "APPROVED" },
    );
    const approval = { ...readiness, id: "visa-approval", category: "VISA", auto_source: "VISAS_ALL_APPROVED", due_at: "2026-09-21T12:00:00Z" } as const;
    const batch = {
      id: "batch",
      departure_group_id: group.id,
      batch_reference: "B-001",
      owner_name: "Visa desk",
      status: "PARTIALLY_RESOLVED",
      submission_deadline: "2026-09-18T12:00:00Z",
    } as const;
    const blockers = buildBlockers(group, data, [approval], data.pilgrims, Date.parse(NOW), [batch]);
    expect(blockers.find((blocker) => blocker.id === "visa-submission-batch")).toMatchObject({
      dueAt: batch.submission_deadline,
      owner: "Visa desk",
      recordIds: [pilgrim.id, "missing-docs"],
      deadline: { nextStep: expect.stringContaining("Submit 1 ready now") },
    });
    expect(blockers.find((blocker) => blocker.id === "visa-pending")).toMatchObject({
      dueAt: approval.due_at,
      recordIds: [pilgrim.id, "missing-docs", "lodged"],
    });
    expect(buildBlockers(group, data, [], data.pilgrims, Date.parse(NOW), [{ ...batch, status: "SUBMITTED" }])
      .some((blocker) => blocker.id === "visa-submission-batch")).toBe(false);
  });

  it("groups only unsettled bookings with the same upcoming payment cutoff", () => {
    const { group, data, pilgrim, booking } = operationalFixture();
    booking.next_due_at = "2026-09-19T12:00:00Z";
    data.bookings.push(
      { ...booking, id: "same", next_due_at: "2026-09-19T17:30:00+05:30" },
      { ...booking, id: "later", next_due_at: "2026-09-20T12:00:00Z" },
      { ...booking, id: "settled", outstanding_balance: 0 },
      { ...booking, id: "waitlisted", booking_status: "WAITLIST" },
      { ...booking, id: "cancelled", booking_status: "CANCELLED" },
    );
    data.pilgrims.push({ ...pilgrim, id: "family", booking_id: "same" });
    const payments = buildBlockers(group, data, [], data.pilgrims, Date.parse(NOW))
      .filter((blocker) => blocker.tab === "payments");

    expect(payments.map((blocker) => blocker.recordIds)).toEqual([[booking.id, "same"], ["later"]]);
    expect(payments[0].deadline).toMatchObject({
      source: "Booking payment milestone",
      affectedLabel: "2 bookings across 2 travellers",
      travellerIds: [pilgrim.id, "family"],
    });
  });

  it("uses configured supplier confirmation deadlines and links the affected hotel and route", () => {
    const { group, data, readiness } = operationalFixture();
    const dueAt = "2026-09-20T12:00:00Z";
    const hotel = data.accommodations[0];
    hotel.status = "REQUESTED";
    const route = {
      id: "route", departure_group_id: group.id, template_transport_requirement_id: null,
      route_label: "Airport arrival", origin: "Airport", destination: "Hotel", status: "REQUESTED",
      supplier_name: null, supplier_id: null, booking_reference: null, vehicle_type: "COACH",
      vehicle_capacity: 40, passenger_count: 12, pickup_at: null, pickup_location: null,
      driver_name: null, driver_phone: null, coordinator_name: null, coordinator_phone: null,
      internal_cost: null, confirmation_url: null, notes: null,
    } as const;
    data.transports.push({ ...route });
    const requirements = [
      { ...readiness, id: "hotel-confirmation", category: "HOTEL", auto_source: "HOTEL_MAKKAH_CONFIRMED", due_at: dueAt },
      { ...readiness, id: "route-confirmation", category: "TRANSPORT", auto_source: "TRANSPORT_ARRIVAL_CONFIRMED", due_at: dueAt },
    ] as const;

    const blockers = buildBlockers(group, data, [...requirements], data.pilgrims, Date.parse(NOW));
    expect(blockers.find((blocker) => blocker.id === "hotel-" + hotel.id)).toMatchObject({
      tab: "hotels", recordIds: [hotel.id], dueAt, urgency: "EARLY_WARNING",
      deadline: { affectedLabel: expect.stringContaining("group stay") },
    });
    expect(blockers.find((blocker) => blocker.id === "transport-confirmation-route")).toMatchObject({
      tab: "transport", recordIds: ["route"], dueAt, urgency: "EARLY_WARNING",
      deadline: { affectedLabel: "12 planned passengers" },
    });
    expect(blockers.some((blocker) => blocker.id === "readiness-route-confirmation")).toBe(false);
    data.transports[0].status = "CONFIRMED";
    expect(buildBlockers(group, data, [], data.pilgrims, Date.parse(NOW))
      .some((blocker) => blocker.tab === "transport")).toBe(false);
    expect(buildBlockers(group, data, [], data.pilgrims, Date.parse(NOW))
      .find((blocker) => blocker.id === "hotel-" + hotel.id)?.dueAt).toBeNull();
  });
});
