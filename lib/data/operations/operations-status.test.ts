import { describe, expect, it } from "vitest";

import { flightIssues, isSupplierConfirmed, isSupplierPending } from "./operations-status";

const base = {
  ticketingDeadline: null,
  seatsHeld: 10,
  seatsTicketed: 10,
  sectorSeatsHeld: 10,
  sectorDemand: 10,
  nameMismatchCount: 0,
  nowMs: Date.parse("2026-09-27T00:00:00Z"),
  riskDays: 7,
};

describe("supplier confirmation", () => {
  it("does not treat a draft or held flight as confirmed", () => {
    for (const status of ["DRAFT", "HELD"]) {
      expect(isSupplierConfirmed({ serviceKind: "FLIGHT", status })).toBe(false);
      expect(isSupplierPending({ serviceKind: "FLIGHT", status })).toBe(true);
    }
    expect(isSupplierConfirmed({ serviceKind: "FLIGHT", status: "TICKETED" })).toBe(true);
  });

  it("counts a cancelled service as neither confirmed nor pending", () => {
    const row = { serviceKind: "TRANSPORT", status: "CANCELLED" };
    expect(isSupplierConfirmed(row)).toBe(false);
    expect(isSupplierPending(row)).toBe(false);
  });
});

describe("flightIssues", () => {
  it("reports ticketing, capacity and name problems together", () => {
    const issues = flightIssues({
      ...base,
      ticketingDeadline: "2026-09-26T00:00:00Z",
      seatsTicketed: 4,
      sectorDemand: 13,
      nameMismatchCount: 2,
    });
    expect(issues.map((issue) => issue.kind)).toEqual(["OVERDUE", "SEATS_SHORT", "NAME_MISMATCH"]);
  });

  it("is clear only when nothing is wrong", () => {
    expect(flightIssues(base)).toEqual([]);
  });
});
