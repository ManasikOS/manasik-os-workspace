import { describe, expect, it } from "vitest";

import { buildExceptionImpact } from "./exception-impact";

const deviation = (over: object) => ({
  id: "d", deviationType: "OWN_FLIGHT", status: "APPROVED", summary: "Flies separately", blocksDeparture: true,
  linkedFlightId: "f1", linkedAccommodationId: null, linkedTransportId: null, ...over,
});
const impact = (deviations: object[], money: ((n: number) => string) | null = String) =>
  buildExceptionImpact({
    row: {
      deviations, charges: [{ label: "Fare change", amount: 500, quantity: 2, chargeType: "FLIGHT_VARIATION", voidedAt: null }],
      flightStatus: "PENDING", roomOccupancyType: "DOUBLE", roomTypePreference: "DOUBLE",
      roomAssignmentStatus: "ASSIGNED", documentsCompleted: 1, documentsRequired: 3, visaStatus: "SUBMITTED",
      outstandingBalance: 900, bookingReference: "BK1",
    } as never,
    flights: [{ id: "f1", airline: "UL", flightNumber: "281" }] as never,
    accommodations: [],
    transports: [],
    money,
    balance: money,
  });
const area = (areas: ReturnType<typeof impact>, key: string) => areas.find((a) => a.key === key)!;

describe("buildExceptionImpact", () => {
  it("names the change, the affected record, the departure hold and the money", () => {
    const areas = impact([deviation({})]);
    expect(area(areas, "ticketing").changes).toEqual(["Flies separately (Approved)", "Affects UL 281"]);
    expect(area(areas, "readiness").changes).toEqual(["Holds departure: Flies separately (Approved)"]);
    expect(area(areas, "charges").current).toBe("Net change 1000");
    expect(area(areas, "balance").current).toContain("900");
    expect(area(areas, "rooming").changes).toEqual([]);
  });

  it("ignores declined requests and hides money from roles without it", () => {
    const areas = impact([deviation({ status: "DECLINED" })], null);
    expect(area(areas, "ticketing").changes).toEqual([]);
    expect(areas.map((a) => a.key)).toEqual(["ticketing", "rooming", "transport", "readiness"]);
  });
});
