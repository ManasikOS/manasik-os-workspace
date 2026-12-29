import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { alertedPercentThisMonth } = await import("./whatsapp-billing-repository");

const events = [
  { created_at: "2026-11-30T18:00:00.000Z", detail: { percent: 100 } }, // 30 Nov 23:30 in Colombo
  { created_at: "2026-11-30T19:00:00.000Z", detail: { percent: 50 } }, // 1 Dec 00:30 in Colombo
];

const db = {
  from: () => {
    let since = "";
    const query = {
      select: () => query,
      eq: () => query,
      gte: (_column: string, value: string) => {
        since = value;
        return query;
      },
      then: (resolve: (value: unknown) => void) => resolve({ data: events.filter((event) => event.created_at >= since), error: null }),
    };
    return query;
  },
} as never;

describe("alertedPercentThisMonth", () => {
  it("counts only this Colombo month's alerts, so thresholds fire again each month", async () => {
    expect(await alertedPercentThisMonth(db, "agency-a", new Date("2026-12-15T00:00:00Z"))).toBe(50);
    expect(await alertedPercentThisMonth(db, "agency-a", new Date("2027-01-15T00:00:00Z"))).toBe(0);
  });
});
