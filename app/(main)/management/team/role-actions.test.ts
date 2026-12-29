import { describe, expect, it, vi } from "vitest";

const createRole = vi.fn();
let role = "CEO";

vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("next/headers", () => ({ cookies: async () => ({}) }));
vi.mock("@/lib/dal", () => ({ requireUser: async () => ({ id: "staff-1" }) }));
vi.mock("@/lib/supabase/server", () => ({ createClient: () => ({}) }));
vi.mock("@/lib/data/departure-groups/departure-groups", () => ({ getCurrentStaffRole: async () => ({ role, roleId: null, agencyId: "a1" }) }));
vi.mock("@/lib/access/dynamic-capabilities", () => ({ loadDynamicCapabilities: async (_db: unknown, _id: unknown, _m: unknown, base: unknown) => base }));
vi.mock("@/lib/data/settings/role-permissions-repository", async (original) => ({ ...(await original<object>()), createRole }));

const { createRoleAction, listRolesAction } = await import("./role-actions");

describe("role management", () => {
  it("is refused to the CEO, who can only read the directory", async () => {
    role = "CEO";
    expect((await listRolesAction()).ok).toBe(false);
    expect((await createRoleAction({ name: "Helper", baseRole: "ADMIN" })).ok).toBe(false);
    expect(createRole).not.toHaveBeenCalled();
  });
});
