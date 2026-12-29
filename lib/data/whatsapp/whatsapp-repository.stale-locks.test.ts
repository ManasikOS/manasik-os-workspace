import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { releaseStaleLocks } = await import("./whatsapp-repository");

function fakeDb(stale: Record<string, unknown>[]) {
  const updates: Record<string, unknown>[] = [];
  const db = {
    from: () => {
      const query = {
        select: () => query,
        eq: () => query,
        lt: () => query,
        update: (values: Record<string, unknown>) => {
          updates.push(values);
          return query;
        },
        then: (resolve: (value: unknown) => void) => resolve({ data: stale, error: null }),
      };
      return query;
    },
  } as never;
  return { db, updates };
}

describe("releaseStaleLocks", () => {
  it("spends an attempt on each lost run and stops retrying at the limit", async () => {
    const { db, updates } = fakeDb([
      { id: "1", attempts: 0, max_attempts: 3, locked_at: "x" },
      { id: "2", attempts: 2, max_attempts: 3, locked_at: "x" },
    ]);
    await releaseStaleLocks(db);
    expect(updates.map((update) => [update.status, update.attempts])).toEqual([["QUEUED", 1], ["DEAD", 3]]);
  });
});
