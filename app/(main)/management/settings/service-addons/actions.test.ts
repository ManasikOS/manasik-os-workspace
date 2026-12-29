import { describe, expect, it, vi } from "vitest";

const upsertServiceAddon = vi.fn();
const deleteServiceAddon = vi.fn();
let role = "GUIDE";

vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("next/headers", () => ({ cookies: async () => ({}) }));
vi.mock("@/lib/dal", () => ({ requireUser: async () => ({ id: "staff-1" }) }));
vi.mock("@/lib/supabase/server", () => ({ createClient: () => ({}) }));
vi.mock("@/lib/data/departure-groups/departure-groups", () => ({ getCurrentStaffRole: async () => ({ role }) }));
vi.mock("@/lib/data/settings/service-addons", () => ({ upsertServiceAddon, deleteServiceAddon, toggleAddonActive: vi.fn() }));

const { upsertServiceAddonAction, deleteServiceAddonAction } = await import("./actions");

const addon = { code: "BAG", name: "Extra bag", category: "OTHER" as const, defaultAmount: -1, unit: "FLAT" as const, createsDeviation: false, journeyTypes: [] };

describe("service add-on actions", () => {
  it("refuses a role that cannot edit operations settings", async () => {
    role = "GUIDE";
    expect((await upsertServiceAddonAction({ ...addon, defaultAmount: 1 })).ok).toBe(false);
    expect((await deleteServiceAddonAction("22222222-2222-4222-8222-222222222222")).ok).toBe(false);
    expect(upsertServiceAddon).not.toHaveBeenCalled();
    expect(deleteServiceAddon).not.toHaveBeenCalled();
  });

  it("refuses a negative price", async () => {
    role = "ADMIN";
    expect(await upsertServiceAddonAction(addon)).toEqual({ ok: false, error: "The price cannot be negative." });
    expect(upsertServiceAddon).not.toHaveBeenCalled();
  });
});
