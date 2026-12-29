import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const executeDepartureOpsTurn = vi.fn();
vi.mock("@/lib/agent/departure-ops/run", () => ({ executeDepartureOpsTurn, loadGuardrailConfig: async () => ({ guardrailConfig: {}, rejectionCooldownDays: 0 }) }));
vi.mock("@/lib/agent/departure-ops/snapshot", async (original) => ({
  ...(await original<object>()),
  buildOpsSnapshot: async () => ({ fingerprint: "new", group: { tier: "PLANNING" }, readiness: { items: [], score: 0 }, blockers: [] }),
}));
vi.mock("@/lib/data/settings/settings-repository", () => ({ getAgencySettings: async () => ({ agency_name: "A", timezone: "Asia/Colombo" }) }));

const { reviewGroupIfDue } = await import("./scheduler");

function context() {
  const upserts: Record<string, unknown>[] = [];
  const db = {
    from: (table: string) => {
      const query = {
        select: () => query,
        eq: () => query,
        maybeSingle: async () => ({ data: table === "ai_settings" ? { departure_ops_enabled: true, departure_ops_mode: "SHADOW" } : null, error: null }),
        upsert: async (row: Record<string, unknown>) => {
          upserts.push(row);
          return { error: null };
        },
      };
      return query;
    },
  };
  return { ctx: { agencyId: "a", groupId: "g", db } as never, upserts };
}

describe("reviewGroupIfDue", () => {
  it("does not record a failed run as a review of the current state", async () => {
    executeDepartureOpsTurn.mockResolvedValue({ status: "MODEL_ERROR", fingerprint: "new", tier: "PLANNING" });
    const { ctx, upserts } = context();
    await reviewGroupIfDue(ctx);
    expect(upserts).toHaveLength(1);
    expect(upserts[0]).not.toHaveProperty("last_fingerprint");
    expect(upserts[0]).toHaveProperty("next_run_at");
  });
});
