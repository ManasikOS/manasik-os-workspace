import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { getAgencySettings } = await import("./settings-repository");

const rows = [
  { id: "s-a", agency_id: "agency-a", singleton: true, agency_name: "A" },
  { id: "s-b", agency_id: "agency-b", singleton: true, agency_name: "B" },
];

/** Behaves like PostgREST with the service role: every agency's row is visible unless filtered. */
function serviceDb() {
  return {
    from: () => {
      let matched: Record<string, unknown>[] = rows;
      const query = {
        select: () => query,
        eq: (column: string, value: unknown) => {
          matched = matched.filter((row) => row[column] === value);
          return query;
        },
        maybeSingle: async () => (matched.length > 1 ? { data: null, error: { message: "multiple rows" } } : { data: matched[0] ?? null, error: null }),
      };
      return query;
    },
  } as never;
}

describe("getAgencySettings with two agencies", () => {
  it("returns each agency its own row", async () => {
    expect((await getAgencySettings(serviceDb(), "agency-a")).agency_name).toBe("A");
    expect((await getAgencySettings(serviceDb(), "agency-b")).agency_name).toBe("B");
  });
});
