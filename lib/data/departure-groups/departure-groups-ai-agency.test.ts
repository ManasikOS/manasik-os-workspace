import { describe, expect, it, vi } from "vitest";

const groups = [
  { id: "group-a", agencyId: "agency-a", groupName: "A", salesStatus: "SELLING", groupStatus: "PLANNING", availableSeats: 10, archived: false, daysUntilDeparture: 30 },
  { id: "group-b", agencyId: "agency-b", groupName: "B", salesStatus: "SELLING", groupStatus: "PLANNING", availableSeats: 10, archived: false, daysUntilDeparture: 30 },
];

vi.mock("@/lib/data/departure-groups/departure-groups", () => ({
  listDepartureGroups: async (options?: { agencyId?: string }) => groups.filter((group) => !options?.agencyId || group.agencyId === options.agencyId),
  getGroupPricingRow: async () => null,
  getPackageSnapshotRow: async () => null,
  listConfirmedFlights: async () => [],
  listConfirmedHotels: async () => [],
}));

const { canHoldSeats } = await import("./departure-groups-ai");

const scope = (agencyId: string) => ({ client: {} as never, agencyId });

describe("AI departure reads with a service client", () => {
  it("never offers another agency's departure", async () => {
    expect(await canHoldSeats("group-a", 1, scope("agency-a"))).toEqual({ ok: true });
    expect(await canHoldSeats("group-b", 1, scope("agency-a"))).toMatchObject({ ok: false });
    expect(await canHoldSeats("group-b", 1, scope("agency-b"))).toEqual({ ok: true });
  });

  it("refuses an empty agency instead of reading every agency", async () => {
    await expect(canHoldSeats("group-a", 1, scope(""))).rejects.toThrow("agency is required");
  });
});
