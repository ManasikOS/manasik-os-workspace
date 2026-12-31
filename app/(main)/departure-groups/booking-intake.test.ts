import { describe, expect, it } from "vitest";

import { validateBookingRequest } from "@/lib/data/departure-groups/departure-groups-bookings";

import { bookingIntake } from "./booking-intake";

const groupStatuses = ["PLANNING", "PREPARING", "READY_TO_DEPART", "DEPARTED", "COMPLETED", "CLOSED", "CANCELLED"] as const;
const salesStatuses = ["SELLING", "LIMITED_AVAILABILITY", "WAITLIST", "SALES_CLOSED", "CANCELLED"] as const;

describe("bookingIntake", () => {
  it("never offers a booking the server would refuse", () => {
    for (const groupStatus of groupStatuses) {
      for (const salesStatus of salesStatuses) {
        for (const availableSeats of [0, 5]) {
          for (const waitlistEnabled of [true, false]) {
            const intake = bookingIntake({ groupStatus, salesStatus, availableSeats, waitlistEnabled, daysUntilDeparture: 1 });
            const server = (bookingStatus: "CONFIRMED" | "WAITLIST") =>
              validateBookingRequest(
                {
                  group_name: "G",
                  group_status: groupStatus,
                  sales_status: salesStatus,
                  available_seats: availableSeats,
                  waitlist_enabled: waitlistEnabled,
                },
                { bookingStatus, travellerCount: 1 },
              ).ok;
            if (intake.kind === "open") expect(server("CONFIRMED")).toBe(true);
            if (intake.kind === "waitlist") {
              expect(server("WAITLIST")).toBe(true);
              expect(server("CONFIRMED")).toBe(false);
            }
            if (intake.kind === "closed") expect(server("CONFIRMED")).toBe(false);
          }
        }
      }
    }
  });

  it("closes intake once the departure date has passed, recorded or not", () => {
    const group = {
      groupStatus: "PREPARING",
      salesStatus: "SELLING",
      availableSeats: 5,
      waitlistEnabled: true,
    } as const;
    expect(bookingIntake({ ...group, daysUntilDeparture: -1 })).toMatchObject({ kind: "closed", label: "Group departed" });
    expect(bookingIntake({ ...group, daysUntilDeparture: 0 }).kind).toBe("open");
  });
});
