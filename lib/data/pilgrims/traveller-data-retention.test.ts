import { describe, expect, it, vi } from "vitest";

const erase = vi.fn<(input: { pilgrimId: string }) => Promise<{ ok: true; filesRemoved: number }>>(async () => ({
  ok: true,
  filesRemoved: 0,
}));
vi.mock("@/lib/data/departure-groups/departure-groups", () => ({
  eraseTravellerSensitiveData: (input: { pilgrimId: string }) => erase(input),
}));

import type { Db } from "@/lib/data/departure-groups/departure-groups-repository";
import { runTravellerRetentionForAgency } from "./traveller-data-retention";

/** Every filter returns the builder; awaiting it gives the table's rows. */
function fakeDb(tables: Record<string, unknown[]>): Db {
  return {
    from: (table: string) => {
      const result = { data: tables[table] ?? [], error: null, count: 0 };
      const builder: unknown = new Proxy(
        {},
        {
          get: (_target, key) =>
            key === "then" ? (resolve: (value: typeof result) => void) => resolve(result) : () => builder,
        },
      );
      return builder;
    },
  } as unknown as Db;
}

const traveller = (id: string, booking: string, seat = "CONFIRMED") => ({
  id,
  departure_group_id: "group-1",
  booking_id: booking,
  seat_status: seat,
});

describe("runTravellerRetentionForAgency", () => {
  it("does not let travellers who cannot be erased use up the run's limit", async () => {
    const db = fakeDb({
      departure_groups: [{ id: "group-1" }],
      departure_group_bookings: [{ id: "owing" }],
      departure_group_pilgrims: [
        traveller("a", "owing"),
        traveller("b", "paid", "REFUND_PENDING"),
        traveller("c", "paid"),
        traveller("d", "paid"),
      ],
    });

    const summary = await runTravellerRetentionForAgency(db, "agency-1", { dryRun: true, maxTravellers: 1 });

    expect(erase.mock.calls.map(([input]) => input.pilgrimId)).toEqual(["c"]);
    expect(summary).toMatchObject({ travellersErased: 1, travellersSkipped: 2, travellersConsidered: 3, failures: 0 });
  });
});
