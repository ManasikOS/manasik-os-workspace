import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/agent/kernel/proposals/registry", () => ({ getExecutor: vi.fn() }));
vi.mock("@/lib/data/team/staff-notifications", () => ({ notifyProposalPending: vi.fn() }));
vi.mock("@/lib/agent/kernel/proposals/capabilities", () => ({ resolveCapability: async () => true }));

import type { Db } from "@/lib/agent/kernel/proposals/context-pack";

import { rejectProposal, type DecisionActor } from "./service";

const actor: DecisionActor = {
  agencyId: "agency",
  role: "OPERATIONS",
  roleId: null,
  actor: { id: "staff", name: "Operations", agencyId: "agency" },
  highRiskRoles: ["ADMIN"],
};

function clientWithClaim(claimed: boolean) {
  const recordEvent = vi.fn().mockResolvedValue({ error: null });
  const filters = vi.fn().mockReturnThis();
  const update = vi.fn().mockReturnValue({
    eq: filters,
    select: vi.fn().mockResolvedValue({
      data: claimed ? [{ id: "proposal" }] : [],
      error: null,
    }),
  });
  const client = {
    from: (table: string) => table === "agent_proposal_events"
      ? { insert: recordEvent }
      : {
          select: () => ({
            eq: filters,
            maybeSingle: async () => ({
              data: { id: "proposal", module: "departure_groups", risk: "MEDIUM", status: "PROPOSED" },
              error: null,
            }),
          }),
          update,
        },
  } as unknown as Db;
  return { client, filters, recordEvent, update };
}

describe("proposal dismissal", () => {
  it("reports a competing decision without recording a dismissal", async () => {
    const { client, recordEvent, filters } = clientWithClaim(false);

    await expect(rejectProposal("proposal", actor, client, "Already handled"))
      .resolves.toEqual({ ok: false, error: "This proposal has already been decided." });
    expect(filters).toHaveBeenCalledWith("status", "PROPOSED");
    expect(recordEvent).not.toHaveBeenCalled();
  });

  it("records the deciding staff member and reason when the dismissal wins", async () => {
    const { client, update, recordEvent } = clientWithClaim(true);

    await expect(rejectProposal("proposal", actor, client, "Already handled")).resolves.toEqual({ ok: true });
    expect(update).toHaveBeenCalledWith(expect.objectContaining({
      status: "REJECTED", decided_by: "staff", decision_note: "Already handled",
    }));
    expect(recordEvent).toHaveBeenCalledWith(expect.objectContaining({
      event: "REJECTED", detail: { note: "Already handled" },
    }));
  });
});
