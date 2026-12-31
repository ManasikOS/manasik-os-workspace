import { beforeEach, describe, expect, it, vi } from "vitest";

import { capabilitiesFor, type StaffRole } from "@/lib/access/departure-groups-access";
import { operationalFixture } from "@/lib/data/departure-groups/departure-groups-phase-a-fixtures";
import { updateAccommodationInStore } from "@/lib/data/departure-groups/departure-groups-rooming";
import { upsertTransportInStore } from "@/lib/data/departure-groups/departure-groups-transport";

import { updateAccommodationAction, upsertGroupTransportAction } from "./actions";

// Action schemas only accept UUIDs; the shared fixture uses readable ids.
const ROUTE_ID = "11111111-1111-4111-8111-111111111111";
const HOTEL_ID = "22222222-2222-4222-8222-222222222222";

const state = vi.hoisted(() => ({
  role: "VISA" as string,
  fixture: null as unknown,
}));

vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("next/headers", () => ({ cookies: async () => ({}) }));
vi.mock("@/lib/dal", () => ({ requireUser: async () => ({ id: "staff-1" }) }));
vi.mock("@/lib/supabase/server", () => ({ createClient: () => ({}) }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({}) }));
// The real store mutations run against an in-memory fixture; only the session and persistence are replaced.
vi.mock("@/lib/data/departure-groups/departure-groups", () => {
  const fixture = () => state.fixture as ReturnType<typeof operationalFixture>;
  return {
    getCurrentStaffRole: async () => ({ role: state.role, roleId: null, name: "Staff", staffId: "staff-1" }),
    getCurrentDepartureCapabilities: async () => capabilitiesFor(state.role as StaffRole),
    updateGroupAccommodation: async (input: Parameters<typeof updateAccommodationInStore>[1]) =>
      updateAccommodationInStore(fixture().data, input, fixture().actor),
    upsertGroupTransport: async (input: Parameters<typeof upsertTransportInStore>[1]) =>
      upsertTransportInStore(fixture().data, input, fixture().actor),
  };
});

const fixture = () => state.fixture as ReturnType<typeof operationalFixture>;

const route = {
  routeLabel: "Jeddah to Makkah",
  origin: "Jeddah",
  destination: "Makkah",
  status: "REQUESTED",
  vehicleType: "COACH",
} as const;

/** What the Edit sheets send: a blank or hidden cost field arrives as no `internalCost` at all. */
const saveRoute = (extra: { internalCost?: number } = {}) =>
  upsertGroupTransportAction({ ...route, ...extra, id: ROUTE_ID, departureGroupId: fixture().group.id });

const saveHotel = (extra: { internalCost?: number } = {}) =>
  updateAccommodationAction({
    ...extra,
    id: HOTEL_ID,
    departureGroupId: fixture().group.id,
    hotelName: "Renamed hotel",
    status: "REQUESTED",
    checkInDate: "2026-10-15",
    checkOutDate: "2026-10-20",
    roomCapacity: 4,
    roomsReserved: 1,
  });

const storedRoute = () => fixture().data.transports[0];
const storedHotel = () => fixture().data.accommodations.find((a) => a.id === HOTEL_ID)!;

beforeEach(() => {
  const next = operationalFixture();
  const created = upsertTransportInStore(next.data, { ...route, departureGroupId: next.group.id, internalCost: 500 }, next.actor);
  if (!created.ok) throw new Error(created.error);
  next.data.transports[0].id = ROUTE_ID;
  next.data.accommodations.find((a) => a.city === "MAKKAH")!.id = HOTEL_ID;
  state.fixture = next;
});

describe("supplier cost on transport and accommodation saves", () => {
  describe("a role that manages bookings but cannot see costs (Visa)", () => {
    beforeEach(() => {
      state.role = "VISA";
    });

    it("keeps the stored cost", async () => {
      expect((await saveRoute()).ok).toBe(true);
      expect(await saveHotel()).toMatchObject({ ok: true });

      expect(storedRoute().internal_cost).toBe(500);
      expect(storedHotel().internal_cost).toBe(100);
      expect(storedHotel().hotel_name).toBe("Renamed hotel");
    });

    it("cannot overwrite it with a hand-made request", async () => {
      await saveRoute({ internalCost: 1 });
      await saveHotel({ internalCost: 1 });

      expect(storedRoute().internal_cost).toBe(500);
      expect(storedHotel().internal_cost).toBe(100);
    });
  });

  describe("a role that can see costs (Operations)", () => {
    beforeEach(() => {
      state.role = "OPERATIONS";
    });

    it("changes it", async () => {
      await saveRoute({ internalCost: 750 });
      await saveHotel({ internalCost: 250 });

      expect(storedRoute().internal_cost).toBe(750);
      expect(storedHotel().internal_cost).toBe(250);
    });

    it("clears it by leaving the field blank", async () => {
      await saveRoute();
      await saveHotel();

      expect(storedRoute().internal_cost).toBeNull();
      expect(storedHotel().internal_cost).toBeNull();
    });
  });

  it("keeps it when a writer other than the sheet sends no cost (the agent's accommodation update)", () => {
    const { data, group, actor } = fixture();
    const outcome = updateAccommodationInStore(
      data,
      {
        id: HOTEL_ID,
        departureGroupId: group.id,
        hotelName: "Renamed hotel",
        status: "REQUESTED",
        checkInDate: "2026-10-15",
        checkOutDate: "2026-10-20",
        roomCapacity: 4,
        roomsReserved: 1,
      },
      actor,
    );

    expect(outcome.ok).toBe(true);
    expect(storedHotel().internal_cost).toBe(100);
  });
});
