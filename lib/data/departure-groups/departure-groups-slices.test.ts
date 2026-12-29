import { describe, expect, it } from "vitest";

import type { DepartureGroupStore } from "@/lib/types/departure-groups";
import { splitStoreByGroup } from "./departure-groups-slices";

const rows = <T>(partial: object) => partial as T;

function store(): DepartureGroupStore {
  return rows<DepartureGroupStore>({
    groups: [{ id: "a" }, { id: "b" }],
    snapshots: [],
    pricing: [],
    flights: [],
    accommodations: [
      { id: "stay-a", departure_group_id: "a" },
      { id: "stay-b", departure_group_id: "b" },
    ],
    roomAssignments: [
      { pilgrim_id: "p2", accommodation_id: "stay-b" },
      { pilgrim_id: "p1", accommodation_id: "stay-a" },
    ],
    transports: [],
    bookings: [],
    pilgrims: [
      { id: "p1", departure_group_id: "a" },
      { id: "p2", departure_group_id: "b" },
      { id: "p3", departure_group_id: "a" },
    ],
    pilgrimDocuments: [],
    readinessItems: [],
  });
}

describe("splitStoreByGroup", () => {
  it("gives each group only its own rows, in their original order", () => {
    const slice = splitStoreByGroup(store()).get("a")!;

    expect(slice.groups.map((g) => g.id)).toEqual(["a"]);
    expect(slice.pilgrims.map((p) => p.id)).toEqual(["p1", "p3"]);
    expect(slice.roomAssignments.map((r) => r.pilgrim_id)).toEqual(["p1"]);
  });

  it("shares row objects, so a change through a slice reaches the store", () => {
    const whole = store();
    splitStoreByGroup(whole).get("b")!.pilgrims[0].documents_required = 4;

    expect(whole.pilgrims[1].documents_required).toBe(4);
  });
});
