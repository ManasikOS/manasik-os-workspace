import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const createGroupBooking = vi.fn();
vi.mock("@/lib/data/departure-groups/departure-groups", () => ({ createGroupBooking }));
const canHoldSeats = vi.fn(async () => ({ ok: false, reason: "reached the seat check" }));
vi.mock("@/lib/data/departure-groups/departure-groups-ai", () => ({ canHoldSeats, getSellableGroupForAi: vi.fn() }));

const { createBookingTools } = await import("./booking");

const REVIEWED_AT = "2026-12-01T10:00:00.000Z";

function context(customerMessageAt: string) {
  const session = { id: "s1", current_step: "REVIEW", departure_group_id: "g1", travellers: 1, collected: {}, updated_at: REVIEWED_AT };
  const db = {
    from: (table: string) => {
      let after = "";
      const query = {
        select: () => query,
        eq: () => query,
        limit: () => query,
        gt: (_column: string, value: string) => {
          after = value;
          return query;
        },
        maybeSingle: async () => ({
          data: table === "booking_sessions" ? session : customerMessageAt > after ? { id: "m1" } : null,
          error: null,
        }),
      };
      return query;
    },
  };
  return { agencyId: "agency-a", conversationId: "c1", db } as never;
}

async function confirm(customerMessageAt: string): Promise<string> {
  const tool = createBookingTools(context(customerMessageAt))[3] as unknown as { run: (args: unknown) => Promise<string> };
  return tool.run({ sessionId: "s1", confirmationText: "yes" });
}

beforeEach(() => vi.clearAllMocks());

describe("confirm_and_hold_booking", () => {
  it("refuses when the customer has not written since the summary", async () => {
    expect(await confirm("2026-12-01T09:59:00.000Z")).toContain("has not replied");
    expect(canHoldSeats).not.toHaveBeenCalled();
    expect(createGroupBooking).not.toHaveBeenCalled();
  });

  it("goes on once they have replied, checking seats for this agency only", async () => {
    expect(await confirm("2026-12-01T10:01:00.000Z")).toContain("reached the seat check");
    expect(canHoldSeats).toHaveBeenCalledWith("g1", 1, expect.objectContaining({ agencyId: "agency-a" }));
  });
});
