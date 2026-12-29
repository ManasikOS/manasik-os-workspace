import { describe, expect, it, vi } from "vitest";

import { guarded } from "@/lib/data/operations/attempt";

describe("guarded", () => {
  it("passes the work's own result through", async () => {
    expect(await guarded("Failed.", async () => ({ ok: true as const, id: "1" }))).toEqual({ ok: true, id: "1" });
  });

  it("turns a thrown error into a plain message", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const result = await guarded("Could not save.", async (): Promise<{ ok: boolean }> => {
      throw new Error("relation does not exist");
    });
    expect(result).toEqual({ ok: false, error: "Could not save." });
    vi.restoreAllMocks();
  });
});
