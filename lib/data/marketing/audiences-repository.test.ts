import { describe, expect, it } from "vitest";

import { listAudienceMembers } from "./audiences-repository";

/** Every filter returns the builder; awaiting it gives the table's rows. Selected columns are recorded. */
function fakeClient(tables: Record<string, unknown>, selected: Record<string, string[]>) {
  return {
    from: (table: string) => {
      const builder: unknown = new Proxy(
        {},
        {
          get: (_target, key) => {
            if (key === "then") return (resolve: (value: unknown) => void) => resolve({ data: tables[table] ?? [], error: null });
            return (...args: unknown[]) => {
              if (key === "select") (selected[table] ??= []).push(String(args[0]));
              return builder;
            };
          },
        },
      );
      return builder;
    },
  } as never;
}

describe("pilgrim audience previews", () => {
  it("takes the journey status from the latest enrolment, not from the pilgrim", async () => {
    const selected: Record<string, string[]> = {};
    const members = await listAudienceMembers(
      fakeClient(
        {
          pilgrims: [{ id: "p1", full_name: "A", whatsapp_number: null, consent_status: "GRANTED", do_not_contact: false }],
          departure_group_pilgrims: [
            { pilgrim_id: "p1", journey_status: "COMPLETED", departure_groups: { departure_date: "2025-01-01" } },
            { pilgrim_id: "p1", journey_status: "BOOKED", departure_groups: { departure_date: "2027-01-01" } },
          ],
        },
        selected,
      ),
      { id: "a", subject_type: "PILGRIM", audience_type: "DYNAMIC", filters: null } as never,
    );

    expect(members[0]?.detail).toBe("BOOKED");
    expect(selected.pilgrims?.join()).not.toContain("journey_status");
  });
});
