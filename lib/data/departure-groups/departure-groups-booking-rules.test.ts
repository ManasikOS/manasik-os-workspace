import { describe, expect, it } from "vitest";

import { emptyStore, persistStore, type Db } from "./departure-groups-repository";
import {
  createGroupBookingInStore,
  moveBookingToGroupInStore,
  nextBookingReference,
  syncSalesStatusToSeats,
  validateBookingRequest,
} from "./departure-groups-bookings";
import { setGroupLifecycleInStore } from "./departure-groups-lifecycle";
import { hasRoomForEveryStay } from "./departure-groups-readiness";
import { formatTime } from "@/app/(main)/departure-groups/utils";
import type { DepartureGroupRow, DepartureGroupStore, GroupActor } from "@/lib/types/departure-groups";
import type { CreateGroupBookingInput } from "@/app/(main)/departure-groups/types";

const actor: GroupActor = { id: "staff-1", name: "Test Staff", agencyId: "agency-1" };

const group = (id: string, overrides: Partial<DepartureGroupRow> = {}) =>
  ({
    id,
    group_name: id,
    group_code: id.toUpperCase(),
    group_status: "PREPARING",
    sales_status: "SELLING",
    departure_date: "2027-02-01",
    capacity: 10,
    booked_seats: 0,
    held_seats: 0,
    available_seats: 10,
    waitlist_enabled: false,
    seat_hold_expiry_hours: 48,
    ...overrides,
  }) as DepartureGroupRow;

const input = (overrides: Partial<CreateGroupBookingInput> = {}): CreateGroupBookingInput => ({
  departureGroupId: "from",
  bookingReference: "",
  bookingStatus: "CONFIRMED",
  primaryContactName: "Jane Doe",
  primaryContactPhone: "+94770000000",
  travellerCount: 2,
  roomOccupancyPreference: "DOUBLE",
  packagePricePerPerson: 1000,
  amountPaid: 0,
  travellers: [{ fullName: "Jane" }, { fullName: "Child", pricePerPerson: 600 }],
  ...overrides,
});

function booked(overrides: Partial<CreateGroupBookingInput> = {}): { data: DepartureGroupStore; bookingId: string } {
  const data = emptyStore();
  data.groups.push(group("from"), group("to"));
  const outcome = createGroupBookingInStore(data, input(overrides), actor);
  if (!outcome.ok) throw new Error(outcome.error);
  return { data, bookingId: outcome.result.bookingId };
}

const move = (data: DepartureGroupStore, bookingId: string, pricePerPerson?: number) =>
  moveBookingToGroupInStore(
    data,
    { bookingId, fromGroupId: "from", toGroupId: "to", pricePerPerson, reissueReference: false },
    actor,
  );

describe("moving a booking and its money", () => {
  it("refuses a rate that would leave less owed than already paid, and keeps the money", () => {
    const { data, bookingId } = booked({ amountPaid: 1600 });
    const outcome = move(data, bookingId, 500);
    expect(outcome.ok).toBe(false);
    expect(data.bookings[0].amount_paid).toBe(1600);
    expect(data.bookings[0].departure_group_id).toBe("from");
  });

  it("does not reprice a child fare when the rate is unchanged", () => {
    const { data, bookingId } = booked({ amountPaid: 1600 });
    // The booking's own rate is the blend of the adult and child fares.
    expect(move(data, bookingId, data.bookings[0].package_price_per_person).ok).toBe(true);
    expect(data.bookings[0].total_booking_value).toBe(1600);
    expect(data.bookings[0].amount_paid).toBe(1600);
  });
});

describe("sales status and departed groups", () => {
  it("does not reopen sales a person closed when a seat is freed", () => {
    const data = emptyStore();
    data.groups.push(group("from", { sales_status: "SALES_CLOSED" }));
    syncSalesStatusToSeats(data, data.groups[0], actor, "2027-01-01T00:00:00.000Z");
    expect(data.groups[0].sales_status).toBe("SALES_CLOSED");
  });

  it("refuses bookings on departed and completed groups", () => {
    for (const status of ["DEPARTED", "COMPLETED"] as const) {
      expect(validateBookingRequest(group("from", { group_status: status }), input()).ok).toBe(false);
    }
  });

  it("records a departure just after midnight in Colombo", () => {
    const data = emptyStore();
    data.groups.push(group("from", { group_status: "READY_TO_DEPART" }));
    // 00:30 on 1 February in Colombo is still 31 January in UTC.
    const outcome = setGroupLifecycleInStore(data, { groupId: "from", action: "MARK_DEPARTED" }, actor, "2027-01-31T19:00:00.000Z");
    expect(outcome.ok).toBe(true);
  });
});

describe("booking references and rooms", () => {
  it("skips a reference that is in use outside the group", () => {
    expect(nextBookingReference("GRP", emptyStore(), ["GRP-BK001"])).not.toBe("GRP-BK001");
  });

  it("needs a room in every stay that is not cancelled", () => {
    const data = emptyStore();
    data.accommodations.push(
      { id: "makkah", departure_group_id: "from", status: "CONFIRMED" } as never,
      { id: "madinah", departure_group_id: "from", status: "CONFIRMED" } as never,
    );
    data.roomAssignments.push({ pilgrim_id: "p", accommodation_id: "makkah" } as never);
    const pilgrim = { id: "p", departure_group_id: "from", room_assignment_status: "ASSIGNED" as const };
    expect(hasRoomForEveryStay(data, pilgrim)).toBe(false);
    data.roomAssignments.push({ pilgrim_id: "p", accommodation_id: "madinah" } as never);
    expect(hasRoomForEveryStay(data, pilgrim)).toBe(true);
  });
});

describe("times and conflicts", () => {
  it("shows a stored instant on the Colombo clock", () => {
    expect(formatTime("2027-02-01T09:00:00.000Z")).toBe("14:30");
  });

  it("reports a lost version race as a conflict, not a partial write, when nothing was saved", async () => {
    const before = emptyStore();
    before.bookings.push({ id: "b", departure_group_id: "from", row_version: 1, amount_paid: 0 } as never);
    const after = structuredClone(before);
    after.bookings[0].amount_paid = 5;
    const builder = {
      update: () => builder,
      eq: () => builder,
      select: () => Promise.resolve({ data: [], error: null }),
    };
    const db = { from: () => builder } as unknown as Db;
    await expect(persistStore(db, before, after, "agency-1")).rejects.toMatchObject({ name: expect.not.stringContaining("Partial") });
  });
});

describe("recording a departure that was never marked ready", () => {
  const record = (now: string, reason?: string) => {
    const data = emptyStore();
    data.groups.push(group("from"));
    const outcome = setGroupLifecycleInStore(data, { groupId: "from", action: "MARK_DEPARTED", reason }, actor, now);
    return { data, outcome };
  };

  it("is refused on the departure day, reason or not", () => {
    expect(record("2027-02-01T06:00:00.000Z", "Flew as planned").outcome.ok).toBe(false);
  });

  it("needs a reason once the date has passed", () => {
    expect(record("2027-02-05T06:00:00.000Z").outcome.ok).toBe(false);
    expect(record("2027-02-05T06:00:00.000Z", "  ").outcome.ok).toBe(false);
  });

  it("records it with the reason on the activity trail", () => {
    const { data, outcome } = record("2027-02-05T06:00:00.000Z", "Visa file kept on paper");
    expect(outcome.ok).toBe(true);
    expect(data.groups[0].group_status).toBe("DEPARTED");
    expect(data.groups[0].sales_status).toBe("SALES_CLOSED");
    expect(data.activity.at(-1)?.message).toContain("Visa file kept on paper");
  });
});
