import type { DepartureGroupListItem } from "./types";

/**
 * What the group can take right now, so the screen only offers what the server
 * will accept. Follows `validateBookingRequest`, and is stricter in one case:
 * a departure date in the past closes intake even before it is recorded.
 */
export type BookingIntake =
  | { kind: "open"; label: "Add Booking" }
  | { kind: "waitlist"; label: "Add to waitlist"; reason: string }
  | {
      kind: "closed";
      label: "Sales closed" | "Bookings closed" | "Group departed" | "Group full";
      reason: string;
    };

type LifecycleFacts = Pick<
  DepartureGroupListItem,
  "groupStatus" | "daysUntilDeparture"
>;

/** The departure date is behind us but nobody has recorded the departure. */
export function departureNotRecorded(group: LifecycleFacts): boolean {
  return (
    group.daysUntilDeparture < 0 &&
    (group.groupStatus === "PLANNING" ||
      group.groupStatus === "PREPARING" ||
      group.groupStatus === "READY_TO_DEPART")
  );
}

/** Departed by the record or by the calendar: nothing left to sell. */
export function hasDeparted(group: LifecycleFacts): boolean {
  return (
    group.groupStatus === "DEPARTED" ||
    group.groupStatus === "COMPLETED" ||
    departureNotRecorded(group)
  );
}

export function bookingIntake(
  group: LifecycleFacts &
    Pick<
      DepartureGroupListItem,
      "salesStatus" | "availableSeats" | "waitlistEnabled"
    >,
): BookingIntake {
  const { groupStatus, salesStatus, availableSeats, waitlistEnabled } = group;
  if (
    groupStatus === "CANCELLED" ||
    groupStatus === "CLOSED" ||
    salesStatus === "CANCELLED"
  ) {
    return {
      kind: "closed",
      label: "Bookings closed",
      reason: "This group is closed to new bookings.",
    };
  }
  if (hasDeparted(group)) {
    return {
      kind: "closed",
      label: "Group departed",
      reason: "This group has already departed.",
    };
  }
  if (salesStatus === "SALES_CLOSED") {
    return {
      kind: "closed",
      label: "Sales closed",
      reason: "Sales are closed for this group. Reopen sales before adding a booking.",
    };
  }
  if (salesStatus === "WAITLIST" || (availableSeats <= 0 && waitlistEnabled)) {
    return {
      kind: "waitlist",
      label: "Add to waitlist",
      reason: "This group is taking waitlist entries only.",
    };
  }
  if (availableSeats <= 0) {
    return {
      kind: "closed",
      label: "Group full",
      reason: "There are no seats left and the waitlist is off.",
    };
  }
  return { kind: "open", label: "Add Booking" };
}
