import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const toolRunner = vi.fn();
vi.mock("@/lib/agent/kernel/runner", () => ({ getClient: () => ({ beta: { messages: { toolRunner } } }), isAiConfigured: () => true, MODEL_ID: "model" }));
vi.mock("@/lib/agent/whatsapp/prompt", () => ({ buildSystemPrompt: async () => "" }));
vi.mock("@/lib/agent/whatsapp/tools/registry", () => ({ buildToolSet: () => [], loadAiCapabilities: async () => ({ max_turns_per_conversation: 2 }) }));
vi.mock("@/lib/data/whatsapp/whatsapp-repository", () => ({ listMessages: async () => [] }));
vi.mock("@/lib/data/inbox/inbox-risk-repository", () => ({ loadProtectionContext: vi.fn() }));

const { runAgentTurn } = await import("./runtime");

const db = {
  from: () => {
    const query = { select: () => query, eq: () => query, then: (resolve: (value: unknown) => void) => resolve({ count: 2, error: null }) };
    return query;
  },
};

describe("runAgentTurn at the reply limit", () => {
  it("stops before calling the model", async () => {
    const result = await runAgentTurn({ db, agencyId: "a", conversationId: "c" } as never, {} as never);
    expect(result.outcome).toEqual({ status: "GUARDRAIL_BLOCKED", reason: "max_turns_per_conversation reached (2)" });
    expect(toolRunner).not.toHaveBeenCalled();
  });
});
