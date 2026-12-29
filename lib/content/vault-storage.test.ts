import { describe, expect, it, vi } from "vitest";

import { isAgencyVaultPath, removeVaultFile, resolveVaultFileSignedUrl } from "@/lib/content/vault-storage";

const AGENCY = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

function fakeAdmin(otherUses: number) {
  const remove = vi.fn(async () => ({ error: null }));
  const createSignedUrl = vi.fn(async () => ({ data: { signedUrl: "https://signed" }, error: null }));
  const admin = {
    from: () => ({ select: () => ({ eq: async () => ({ count: otherUses, error: null }) }) }),
    storage: { from: () => ({ remove, createSignedUrl }) },
  };
  return { admin: admin as never, remove, createSignedUrl };
}

describe("vault path scope", () => {
  it("accepts only this agency's own folder", () => {
    expect(isAgencyVaultPath(`${AGENCY}/passport/x.jpg`, AGENCY)).toBe(true);
    for (const path of ["other/passport/x.jpg", `${AGENCY}/../other/x.jpg`, `${AGENCY}/%2e%2e/other/x.jpg`, `${AGENCY}x/y.jpg`]) {
      expect(isAgencyVaultPath(path, AGENCY)).toBe(false);
    }
  });

  it("never signs or removes another agency's object", async () => {
    const { admin, remove, createSignedUrl } = fakeAdmin(0);
    expect(await resolveVaultFileSignedUrl(admin, { agencyId: AGENCY, storagePath: "other/x.jpg" })).toBeNull();
    await removeVaultFile(admin, { agencyId: AGENCY, storagePath: "other/x.jpg" });
    expect(createSignedUrl).not.toHaveBeenCalled();
    expect(remove).not.toHaveBeenCalled();
  });

  it("removes a file only when no other document uses it", async () => {
    const shared = fakeAdmin(1);
    await removeVaultFile(shared.admin, { agencyId: AGENCY, storagePath: `${AGENCY}/a/x.jpg` });
    expect(shared.remove).not.toHaveBeenCalled();

    const unused = fakeAdmin(0);
    await removeVaultFile(unused.admin, { agencyId: AGENCY, storagePath: `${AGENCY}/a/x.jpg` });
    expect(unused.remove).toHaveBeenCalledWith([`${AGENCY}/a/x.jpg`]);
  });
});
