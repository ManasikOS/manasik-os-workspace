import { describe, expect, it } from "vitest";

import { releaseExpiredSeatHoldsInStore } from "@/lib/data/departure-groups/departure-groups-bookings";
import { bookingFixture, NOW } from "./departure-groups-phase-a-fixtures";

const expiredHold = () => {
  const fixture = bookingFixture();
  fixture.booking.booking_status = "HELD";
  fixture.booking.seat_hold_expires_at = "2000-01-01T00:00:00.000Z";
  return fixture;
};

describe("releasing expired seat holds", () => {
  it("releases an unpaid hold", () => {
    const { data, group, booking } = expiredHold();
    expect(releaseExpiredSeatHoldsInStore(data, group.id, NOW).releasedBookings).toBe(1);
    expect(booking.booking_status).toBe("CANCELLED");
  });

  it("keeps a hold whose payment is waiting for verification", () => {
    const { data, group, booking } = expiredHold();
    expect(releaseExpiredSeatHoldsInStore(data, group.id, NOW, new Set([booking.id])).releasedBookings).toBe(0);
    expect(booking.booking_status).toBe("HELD");
  });
});
