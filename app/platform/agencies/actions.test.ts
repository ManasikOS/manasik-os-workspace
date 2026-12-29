import { beforeEach, describe, expect, it, vi } from "vitest";

const AGENCY = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
let isOperator = false;
const adminFrom = vi.fn();

vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("next/headers", () => ({ cookies: async () => ({}) }));
vi.mock("@/lib/dal", () => ({ requireUser: async () => ({ id: "staff-1" }) }));
vi.mock("@/lib/site-url", () => ({ getSiteUrl: async () => "http://localhost" }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({ from: adminFrom }) }));
vi.mock("@/lib/supabase/server", () => ({ createClient: () => ({ rpc: async () => ({ data: isOperator, error: null }) }) }));

const { assignAgencyPlanAction, loadAgencyPlanAssignment } = await import("./actions");

describe("agency plan assignment", () => {
  beforeEach(() => {
    isOperator = false;
    adminFrom.mockReset();
  });

  it("is refused to ordinary staff, even for their own agency", async () => {
    expect(await assignAgencyPlanAction({ agencyId: AGENCY, planCode: "ENTERPRISE" })).toEqual({ ok: false, error: "Not a platform operator." });
    expect(await loadAgencyPlanAssignment(AGENCY)).toBeNull();
    expect(adminFrom).not.toHaveBeenCalled();
  });
});
