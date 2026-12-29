import { beforeEach, describe, expect, it, vi } from "vitest";

const rpc = vi.fn();
const deleteUser = vi.fn(async () => ({ error: null }));
let profileExists = false;

vi.mock("@/lib/supabase/admin", () => ({ hasAdminClient: () => true, createAdminClient: () => ({ rpc }) }));
vi.mock("@/lib/site-url", () => ({ getSiteUrl: async () => "http://localhost" }));

const { revokeSessions, changeStaffRole } = await import("@/lib/data/team/team-repository");
const { removeAccountCreatedByInvite } = await import("@/lib/data/team/invited-auth-user");

const actor = { id: "admin-1", name: "Admin" };

/** Every query resolves to the table's row; `updates` records what was written. */
function fakeDb(rows: Record<string, unknown>) {
  const updates: unknown[] = [];
  const from = (table: string) => {
    const chain: Record<string, unknown> = {};
    for (const name of ["select", "eq", "limit"]) chain[name] = () => chain;
    chain.update = (values: unknown) => (updates.push(values), chain);
    chain.insert = async () => ({ error: null });
    chain.maybeSingle = async () => ({ data: rows[table] ?? null, error: null });
    return chain;
  };
  return { db: { from } as never, updates };
}

describe("revokeSessions", () => {
  beforeEach(() => rpc.mockReset());

  it("uses the revoke_staff_sessions function and surfaces its error", async () => {
    rpc.mockResolvedValue({ error: { message: "nope" } });
    const { db } = fakeDb({ staff_profiles: { agency_id: "agency-1" } });
    expect((await revokeSessions(db, "staff-1", actor)).ok).toBe(false);
    expect(rpc).toHaveBeenCalledWith("revoke_staff_sessions", { p_staff_id: "staff-1", p_agency_id: "agency-1" });
  });

  it("does nothing for a person outside the caller's agency", async () => {
    expect((await revokeSessions(fakeDb({}).db, "staff-1", actor)).ok).toBe(false);
    expect(rpc).not.toHaveBeenCalled();
  });
});

describe("changeStaffRole", () => {
  it("moves role_id together with role", async () => {
    const { db, updates } = fakeDb({
      staff_profiles: { id: "staff-1", role: "GUIDE", status: "ACTIVE", full_name: "Sam" },
      staff_roles: { id: "role-finance" },
    });
    await changeStaffRole(db, "staff-1", "FINANCE", actor);
    expect(updates).toContainEqual({ role: "FINANCE", role_id: "role-finance" });
  });
});

describe("removeAccountCreatedByInvite", () => {
  const admin = {
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: profileExists ? { id: "u1" } : null, error: null }) }) }) }),
    auth: { admin: { deleteUser } },
  } as never;

  beforeEach(() => {
    profileExists = false;
    deleteUser.mockClear();
  });

  it("deletes only an account this invitation created", async () => {
    await removeAccountCreatedByInvite(admin, { id: "u1", created_at: "2026-01-01T00:00:00Z", invited_at: "2026-03-01T00:00:00Z" });
    expect(deleteUser).not.toHaveBeenCalled();
    await removeAccountCreatedByInvite(admin, { id: "u1", created_at: "2026-03-01T00:00:00Z", invited_at: "2026-03-01T00:00:01Z" });
    expect(deleteUser).toHaveBeenCalledWith("u1");
  });
});
