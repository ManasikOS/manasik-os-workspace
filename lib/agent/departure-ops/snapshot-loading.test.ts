import { describe, expect, it } from "vitest";

import type { Db } from "@/lib/data/departure-groups/departure-groups-repository";

import { buildOpsSnapshot } from "./snapshot";

/** Serves whole tables whatever the filters: the point is which tables the snapshot asks for. */
function fakeDb(tables: Record<string, unknown[]>): Db {
  return {
    from(table: string) {
      const builder: Record<string, unknown> = {
        then: (resolve: (value: unknown) => unknown) =>
          Promise.resolve({
            data: structuredClone(tables[table] ?? []),
            error: null,
          }).then(resolve),
      };
      for (const method of ["select", "eq", "in", "order", "range", "limit"])
        builder[method] = () => builder;
      return builder;
    },
  } as unknown as Db;
}

const group = {
  id: "g1",
  agency_id: "a1",
  departure_date: "2099-01-10",
  return_date: "2099-01-20",
  primary_guide_name: "Guide",
};

describe("buildOpsSnapshot", () => {
  it("sees the traveller's documents and room", async () => {
    const db = fakeDb({
      departure_groups: [group],
      departure_group_bookings: [
        {
          id: "b1",
          departure_group_id: "g1",
          booking_status: "CONFIRMED",
          traveller_count: 1,
          amount_paid: 0,
          outstanding_balance: 0,
          next_due_at: null,
        },
      ],
      departure_group_pilgrims: [
        {
          id: "p1",
          departure_group_id: "g1",
          booking_id: "b1",
          seat_status: "CONFIRMED",
          visa_status: "NOT_STARTED",
          room_assignment_status: "ASSIGNED",
          passport_expiry: "2100-01-01",
        },
      ],
      departure_group_accommodations: [
        {
          id: "h1",
          departure_group_id: "g1",
          city: "MAKKAH",
          status: "CONFIRMED",
          nights: 5,
        },
      ],
      departure_group_room_assignments: [
        {
          id: "r1",
          pilgrim_id: "p1",
          accommodation_id: "h1",
          room_id: "room1",
        },
      ],
      departure_group_pilgrim_documents: [
        {
          id: "d1",
          departure_group_id: "g1",
          pilgrim_id: "p1",
          name: "Vaccination card",
          required: true,
          status: "PENDING",
        },
      ],
    });

    const snapshot = await buildOpsSnapshot("a1", "g1", db);

    expect(snapshot?.travellers.documentsOutstanding).toBe(1);
    expect(snapshot?.blockers.map((b) => b.id)).not.toContain(
      "rooming-incomplete",
    );
  });
});
