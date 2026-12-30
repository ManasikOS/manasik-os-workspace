import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const executeDepartureOpsTurn = vi.fn();
const recordDepartureOpsRun = vi.fn(async () => "run-1");
let daysOverdue: number | null = null;

vi.mock("@/lib/agent/departure-ops/run", () => ({ executeDepartureOpsTurn, loadGuardrailConfig: async () => ({ guardrailConfig: {}, rejectionCooldownDays: 0 }) }));
vi.mock("@/lib/agent/departure-ops/telemetry", () => ({ recordDepartureOpsRun }));
vi.mock("@/lib/agent/departure-ops/snapshot", async (original) => ({
  ...(await original<object>()),
  buildOpsSnapshot: async () => ({
    fingerprint: "same",
    group: { tier: "PLANNING" },
    readiness: { items: [{ required: true, status: "NOT_STARTED", daysOverdue }], score: 0 },
    blockers: [],
  }),
}));
vi.mock("@/lib/data/settings/settings-repository", () => ({ getAgencySettings: async () => ({ agency_name: "A", timezone: "Asia/Colombo" }) }));

const { reviewGroupIfDue, sweepDueGroups } = await import("./scheduler");

/** A review context whose group was last reviewed `daysAgo` days ago and has not changed since. */
function context(daysAgo: number, fingerprint = "same") {
  const state = { mode: "INHERIT", last_fingerprint: fingerprint, last_tier: "PLANNING", last_run_at: new Date(Date.now() - daysAgo * 86_400_000).toISOString() };
  const db = {
    from: (table: string) => {
      const query = {
        select: () => query,
        eq: () => query,
        maybeSingle: async () => ({ data: table === "ai_settings" ? { departure_ops_enabled: true, departure_ops_mode: "PROPOSE" } : state, error: null }),
        upsert: async () => ({ error: null }),
      };
      return query;
    },
  };
  return { agencyId: "a", groupId: "g", db } as never;
}

describe("reviewGroupIfDue with an overdue required item", () => {
  beforeEach(() => {
    executeDepartureOpsTurn.mockReset().mockResolvedValue({ status: "OK", fingerprint: "same", tier: "PLANNING" });
  });

  it("does not pay for a model run when the item was already overdue at the last review", async () => {
    daysOverdue = 5;
    expect((await reviewGroupIfDue(context(1))).kind).toBe("NOOP");
    expect(executeDepartureOpsTurn).not.toHaveBeenCalled();
  });

  it("reviews again once a group that was only previewed may write", async () => {
    daysOverdue = null;
    expect((await reviewGroupIfDue(context(1, "preview:same"))).kind).toBe("RAN");
  });

  it("runs once when the item became overdue since the last review", async () => {
    daysOverdue = 1;
    expect((await reviewGroupIfDue(context(1))).kind).toBe("RAN");
  });
});

describe("sweepDueGroups", () => {
  it("reviews live groups and pushes closed ones out of the queue too", async () => {
    const queued: unknown[] = [];
    const rescheduled: string[] = [];
    const rows: Record<string, unknown[]> = {
      departure_group_agent_state: [{ departure_group_id: "closed", agency_id: "a" }, { departure_group_id: "live", agency_id: "a" }],
      departure_groups: [
        { id: "closed", agency_id: "a", departure_date: "2026-01-01", group_status: "CANCELLED" },
        { id: "live", agency_id: "a", departure_date: "2099-01-01", group_status: "PLANNING" },
      ],
    };
    const client = {
      from: (table: string) => {
        const result = { data: rows[table] ?? [], error: null };
        const query = {
          select: () => query,
          lte: () => query,
          neq: () => query,
          order: () => query,
          limit: async () => result,
          in: async () => result,
          insert: async (row: unknown) => {
            queued.push(row);
            return { error: null };
          },
          update: () => ({
            in: async (_column: string, ids: string[]) => {
              rescheduled.push(...ids);
              return { error: null };
            },
          }),
        };
        return query;
      },
    };

    const result = await sweepDueGroups(client as never);

    expect(result).toEqual({ enqueued: 1, alreadyQueued: 0, rescheduled: 2 });
    expect(queued).toHaveLength(1);
    expect(rescheduled.sort()).toEqual(["closed", "live"]);
  });
});
