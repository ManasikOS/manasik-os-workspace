import { beforeEach, describe, expect, it, vi } from "vitest";

const download = vi.fn();
const row = vi.fn();
let role = "ADMIN";

vi.mock("next/headers", () => ({ cookies: vi.fn(async () => ({})) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/dal", () => ({ requireUser: vi.fn(async () => ({ id: "user-1" })) }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: () => ({ from: () => ({ select: () => ({ eq: () => ({ maybeSingle: () => row() }) }) }) }),
}));
vi.mock("@/app/(main)/departure-groups/document-storage", () => ({ createDocumentDownloadUrl: (path: string) => download(path) }));
vi.mock("@/lib/data/departure-groups/departure-groups", () => ({ getCurrentStaffRole: async () => ({ role, name: "Staff" }) }));

import { createReviewDownloadUrlAction } from "./actions";

beforeEach(() => {
  vi.clearAllMocks();
  role = "ADMIN";
  download.mockResolvedValue({ ok: true, url: "signed" });
});

describe("createReviewDownloadUrlAction", () => {
  it("opens the file on the record", async () => {
    row.mockResolvedValue({ data: { file_path: "agency/group/pilgrim/passport.pdf", document_type: "PASSPORT" }, error: null });
    await expect(createReviewDownloadUrlAction("doc-1")).resolves.toEqual({ ok: true, url: "signed" });
    expect(download).toHaveBeenCalledWith("agency/group/pilgrim/passport.pdf");
  });

  it("keeps Finance to payment proofs", async () => {
    role = "FINANCE";
    row.mockResolvedValue({ data: { file_path: "agency/group/pilgrim/passport.pdf", document_type: "PASSPORT" }, error: null });
    expect((await createReviewDownloadUrlAction("doc-1")).ok).toBe(false);
    expect(download).not.toHaveBeenCalled();
  });
});
