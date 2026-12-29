import { beforeEach, describe, expect, it, vi } from "vitest";

const createAgentSubmission = vi.fn();
let status = "ACTIVE";

vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("next/headers", () => ({ cookies: async () => ({}) }));
vi.mock("next/navigation", () => ({ redirect: () => undefined }));
vi.mock("@/lib/supabase/server", () => ({ createClient: () => ({}) }));
vi.mock("@/lib/data/portals/agent-portal-auth", () => ({
  getPortalAgentSession: async () => ({ id: "agent-1", agencyId: "agency-1", name: "Ravi", status }),
}));
vi.mock("@/lib/data/portals/agent-portal-repository", () => ({ createAgentSubmission, listAgentAllocations: async () => [] }));

const { submitAgentProspectAction } = await import("./actions");

const input = { packageId: null, leadName: " Amina ", leadContact: null, notes: null };

describe("submitAgentProspectAction", () => {
  beforeEach(() => {
    status = "ACTIVE";
    createAgentSubmission.mockReset();
  });

  it("takes the agency from the session, not the browser", async () => {
    expect(await submitAgentProspectAction({ ...input, agencyId: "other" } as typeof input)).toEqual({ ok: true });
    expect(createAgentSubmission).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ agencyId: "agency-1", salesAgentId: "agent-1", leadName: "Amina" }));
  });

  it("refuses a suspended agent", async () => {
    status = "SUSPENDED";
    expect((await submitAgentProspectAction(input)).ok).toBe(false);
    expect(createAgentSubmission).not.toHaveBeenCalled();
  });
});
