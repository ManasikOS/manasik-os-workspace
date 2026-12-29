import { beforeEach, describe, expect, it, vi } from "vitest";

const download = vi.fn();
const findVisaRow = vi.fn();
const insertVisaEvent = vi.fn();
const markSubmitted = vi.fn();
const members = vi.fn();

vi.mock("next/headers", () => ({ cookies: vi.fn(async () => ({})) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/dal", () => ({ requireUser: vi.fn(async () => ({ id: "user-1" })) }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: () => ({ from: () => ({ select: () => ({ eq: () => members() }) }) }),
}));
vi.mock("@/app/(main)/departure-groups/document-storage", () => ({ createDocumentDownloadUrl: (path: string) => download(path) }));
vi.mock("@/lib/data/departure-groups/departure-groups", () => ({
  getCurrentStaffRole: async () => ({ role: "ADMIN", name: "Admin" }),
  markGroupApplicationsSubmitted: (input: unknown) => markSubmitted(input),
}));
vi.mock("@/lib/data/visa/visa-repository", () => ({
  findVisaRow: (...a: unknown[]) => findVisaRow(...a),
  loadBatch: async () => ({ id: "batch-1", departure_group_id: "group-1", batch_reference: "B-1" }),
  insertVisaEvent: (...a: unknown[]) => insertVisaEvent(...a),
  updateBatch: vi.fn(),
  updateVisaFields: vi.fn(),
}));

import { createVisaDownloadUrlAction, markBatchSubmittedAction } from "./actions";

beforeEach(() => vi.clearAllMocks());

describe("createVisaDownloadUrlAction", () => {
  it("opens only the file on the record, through the checked and logged download", async () => {
    findVisaRow.mockResolvedValue({ visa_file_path: "agency/group/pilgrim/visa.pdf" });
    download.mockResolvedValue({ ok: true, url: "signed" });
    await expect(createVisaDownloadUrlAction("journey-1")).resolves.toEqual({ ok: true, url: "signed" });
    expect(download).toHaveBeenCalledWith("agency/group/pilgrim/visa.pdf");
  });

  it("signs nothing when the record cannot be read", async () => {
    findVisaRow.mockResolvedValue(null);
    expect((await createVisaDownloadUrlAction("agency/group/pilgrim/visa.pdf")).ok).toBe(false);
    expect(download).not.toHaveBeenCalled();
  });
});

describe("markBatchSubmittedAction", () => {
  it("records SUBMITTED only for applications that actually moved", async () => {
    members
      .mockReturnValueOnce({ data: [{ id: "a", visa_status: "READY_TO_SUBMIT" }, { id: "b", visa_status: "NOT_READY" }], error: null })
      .mockReturnValueOnce({ data: [{ id: "a", visa_status: "SUBMITTED" }, { id: "b", visa_status: "NOT_READY" }], error: null });
    markSubmitted.mockResolvedValue({ ok: true, result: { submittedCount: 1, skipped: [{ fullName: "B", reason: "Not ready" }] } });

    const result = await markBatchSubmittedAction({ batchId: "11111111-1111-4111-8111-111111111111" });

    expect(result).toEqual({ ok: true });
    expect(insertVisaEvent).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(insertVisaEvent.mock.calls[0])).toContain('"a"');
  });
});
