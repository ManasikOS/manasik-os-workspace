import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const persistLeadStore = vi.fn();
vi.mock("@/lib/data/leads/leads-repository", () => ({
  LeadConflictError: class LeadConflictError extends Error {},
  loadLeadStore: async () => ({}),
  snapshotLeadStore: () => ({}),
  persistLeadStore,
}));
vi.mock("@/lib/data/leads/leads", () => ({
  createQuoteRevisionInStore: () => ({ ok: true }),
  extendQuoteValidityInStore: () => ({ ok: true }),
  setFollowUpInStore: () => ({ ok: true }),
}));

const { LeadConflictError } = await import("@/lib/data/leads/leads-repository");
const { quoteRevisionDraftedExecutor } = await import("./quotes");

const run = () => quoteRevisionDraftedExecutor.execute({ quoteId: "q1" }, { db: {}, actor: { id: "u", name: "U" } } as never);

describe("quote proposals when the write is refused", () => {
  it("reports a conflict as a normal failure", async () => {
    persistLeadStore.mockRejectedValueOnce(new (LeadConflictError as unknown as new (message: string) => Error)("Someone else changed this lead just now."));
    expect(await run()).toEqual({ ok: false, error: "Someone else changed this lead just now." });
  });

  it("still throws anything else", async () => {
    persistLeadStore.mockRejectedValueOnce(new Error("database down"));
    await expect(run()).rejects.toThrow("database down");
  });
});
