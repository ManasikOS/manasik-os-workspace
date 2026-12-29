import { describe, expect, it, vi } from "vitest";

import { settleAction, UNREACHABLE_ERROR } from "./settle-action";

describe("settleAction", () => {
  it("passes the action's own answer through", async () => {
    await expect(settleAction(async () => ({ ok: true as const, n: 1 }))).resolves.toEqual({ ok: true, n: 1 });
  });

  it("turns a rejection into an error result", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const rejected = () => Promise.reject<{ ok: true }>(new Error("fetch failed"));
    await expect(settleAction(rejected)).resolves.toEqual({ ok: false, error: UNREACHABLE_ERROR });
    await expect(settleAction(rejected, "Not saved.")).resolves.toEqual({ ok: false, error: "Not saved." });
  });
});
