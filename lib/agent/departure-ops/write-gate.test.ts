import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const mutate = vi.fn(async () => ({ ok: true }));
const createProposal = vi.fn(async () => ({ ok: true }));

vi.mock("@/lib/data/departure-groups/departure-groups", () => ({ mutate }));
vi.mock("@/lib/data/settings/settings-repository", () => ({ getAgencySettings: async () => ({}) }));
vi.mock("@/lib/agent/kernel/proposals/service", () => ({ createProposal }));
vi.mock("@/lib/agent/kernel/proposals/registry", () => ({ getExecutor: () => undefined, PROPOSAL_KINDS: [] }));
vi.mock("@/lib/agent/kernel/runner", () => ({
  MODEL_ID: "test-model",
  isAiConfigured: () => true,
  getClient: () => ({
    beta: {
      messages: {
        // A model turn that stages one of everything, then submits.
        toolRunner: ({ tools }: { tools: { name: string; run: (args: object) => Promise<string> }[] }) =>
          (async function* () {
            const call = (name: string, args: object) => tools.find((tool) => tool.name === name)!.run(args);
            await call("create_task", { title: "t", ownerName: "Amina", dueAt: "2027-01-01", category: "VISA" });
            await call("reassign_task", { taskId: "task", ownerName: "Amina" });
            await call("update_task_status", { taskId: "task", status: "COMPLETE" });
            await call("update_readiness_item_meta", { itemId: "item", notes: "n" });
            await call("record_finding", { severity: "INFO", category: "VISA", headline: "h", detail: "d" });
            await call("submit_review", { summary: "s", confidence: "HIGH", tierAssessment: "ok" });
            yield { stop_reason: "end_turn", usage: { input_tokens: 1, output_tokens: 1 } };
          })(),
      },
    },
  }),
}));
vi.mock("@/lib/agent/departure-ops/prompt", () => ({ buildDepartureOpsSystemPrompt: () => "" }));
vi.mock("@/lib/agent/departure-ops/guardrails", () => ({
  DEFAULT_GUARDRAIL_CONFIG: {},
  applyGuardrails: (buffer: object) => ({ buffer, violations: [] }),
}));

const { executeDepartureOpsTurn } = await import("./run");

function database(settings: object, state: object | null) {
  const writes: string[] = [];
  const rows: Record<string, unknown> = {
    ai_settings: settings,
    departure_group_agent_state: state,
    staff_profiles: { id: "staff", full_name: "Amina" },
  };
  const db = {
    from: (table: string) => {
      const query = {
        select: () => query,
        eq: () => query,
        ilike: () => query,
        maybeSingle: async () => ({ data: rows[table] ?? null, error: null }),
        single: async () => ({ data: { id: "run-1" }, error: null }),
        insert: () => {
          writes.push(table);
          return Object.assign(Promise.resolve({ error: null, count: 1 }), query);
        },
      };
      return query;
    },
  };
  return { db, writes };
}

const snapshot = { fingerprint: "f", group: { tier: "PLANNING" }, readiness: { score: 0 }, blockers: [] };

async function review(settings: { enabled?: boolean; mode: string }, state: object | null = null) {
  const { db, writes } = database(
    { departure_ops_enabled: settings.enabled ?? true, departure_ops_mode: settings.mode },
    state,
  );
  const result = await executeDepartureOpsTurn({ agencyId: "a", groupId: "g", db } as never, {
    snapshot: snapshot as never,
    guardrailConfig: {} as never,
    agencyName: "A",
    agencyTimezone: "Asia/Colombo",
  });
  return { result, writes };
}

const inherit = { mode: "INHERIT", suppressed_until: null };

describe("Copilot write gate", () => {
  beforeEach(() => {
    mutate.mockClear();
    createProposal.mockClear();
  });

  it.each([
    ["agency Shadow", { mode: "SHADOW" }, inherit],
    ["agency Shadow with no group state", { mode: "SHADOW" }, null],
    ["agency Off", { mode: "OFF" }, inherit],
    ["group Shadow over agency Active", { mode: "ACTIVE" }, { mode: "SHADOW", suppressed_until: null }],
    ["group Off over agency Active", { mode: "ACTIVE" }, { mode: "OFF", suppressed_until: null }],
    ["agency switch off", { enabled: false, mode: "ACTIVE" }, inherit],
    ["muted group", { mode: "ACTIVE" }, { mode: "INHERIT", suppressed_until: "2999-01-01T00:00:00Z" }],
    ["unrecognised mode", { mode: "SOMETHING_NEW" }, inherit],
  ])("writes nothing but telemetry and a preview: %s", async (_name, settings, state) => {
    const { result, writes } = await review(settings, state);

    expect(mutate).not.toHaveBeenCalled();
    expect(createProposal).not.toHaveBeenCalled();
    expect(writes).toEqual(["departure_ops_runs", "departure_ops_tool_calls", "departure_ops_run_previews"]);
    expect(result).toMatchObject({ status: "OK", preview: true, committed: { tasks: 0, findings: 0, proposals: 0 } });
  });

  it.each([
    ["agency Propose", { mode: "PROPOSE" }, inherit],
    ["agency Active", { mode: "ACTIVE" }, inherit],
    ["group Propose over agency Shadow", { mode: "SHADOW" }, { mode: "PROPOSE", suppressed_until: null }],
    ["group Active over agency Shadow", { mode: "SHADOW" }, { mode: "ACTIVE", suppressed_until: null }],
    ["expired mute", { mode: "ACTIVE" }, { mode: "INHERIT", suppressed_until: "2000-01-01T00:00:00Z" }],
  ])("commits the review and no preview: %s", async (_name, settings, state) => {
    const { result, writes } = await review(settings, state);

    expect(mutate).toHaveBeenCalledTimes(1);
    expect(writes).toContain("departure_group_agent_findings");
    expect(writes).not.toContain("departure_ops_run_previews");
    expect(result.preview).toBe(false);
  });
});
