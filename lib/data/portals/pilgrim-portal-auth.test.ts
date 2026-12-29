import { describe, expect, it } from "vitest";

import { getPortalSession } from "@/lib/data/portals/pilgrim-portal-auth";
import { emailIlikePattern, isSameEmail } from "@/lib/data/portals/portal-email";

function client(accountStatus: string | null) {
  const rows: Record<string, unknown> = {
    pilgrims: { id: "p1", agency_id: "a1", full_name: "Amina", reference: "R1", whatsapp_number: "" },
    portal_accounts: accountStatus ? { status: accountStatus } : null,
  };
  return {
    auth: { getUser: async () => ({ data: { user: { id: "u1" } } }) },
    from: (table: string) => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: rows[table], error: null }) }) }) }),
  } as never;
}

describe("getPortalSession", () => {
  it("requires an active portal account", async () => {
    expect(await getPortalSession(client("ACTIVE"))).not.toBeNull();
    for (const status of ["REVOKED", "INVITED", null]) expect(await getPortalSession(client(status))).toBeNull();
  });
});

describe("portal email matching", () => {
  it("escapes wildcards and compares exactly, ignoring case", () => {
    expect(emailIlikePattern("a_b%@x.com")).toBe("a\\_b\\%@x.com");
    expect(isSameEmail("A_B@x.com", "a_b@x.com")).toBe(true);
    expect(isSameEmail("aXb@x.com", "a*b@x.com")).toBe(false);
  });
});
