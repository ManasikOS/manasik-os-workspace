import { describe, expect, it, vi } from "vitest";

import { agencyScopedReads } from "./agency-reads";

const rows = [
  { id: "a", agency_id: "agency-a" },
  { id: "b", agency_id: "agency-b" },
];

function fakeDb() {
  return {
    from: vi.fn(() => ({
      select: () => ({ eq: (column: "agency_id", value: string) => Promise.resolve({ data: rows.filter((row) => row[column] === value), error: null }) }),
      insert: vi.fn(),
    })),
  };
}

describe("agencyScopedReads", () => {
  it("returns only the named agency's rows", async () => {
    for (const agencyId of ["agency-a", "agency-b"]) {
      const { data } = await agencyScopedReads(fakeDb() as never, agencyId).from("finance_payment_rows").select("*");
      expect((data as typeof rows).map((row) => row.agency_id)).toEqual([agencyId]);
    }
  });

  it("refuses an empty agency and offers no writes", () => {
    expect(() => agencyScopedReads(fakeDb() as never, "")).toThrow();
    expect("insert" in agencyScopedReads(fakeDb() as never, "agency-a").from("payments")).toBe(false);
  });
});
