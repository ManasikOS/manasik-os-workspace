import { afterEach, describe, expect, it, vi } from "vitest";

import { forgetEverything, recall, remember } from "./session-memory";

describe("session memory", () => {
  afterEach(() => {
    forgetEverything();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("returns a value until its lifetime ends", () => {
    vi.stubGlobal("window", {});
    vi.useFakeTimers();
    remember("k", "ahmed");
    vi.advanceTimersByTime(29 * 60 * 1000);
    expect(recall("k")).toBe("ahmed");
    vi.advanceTimersByTime(2 * 60 * 1000);
    expect(recall("k")).toBeUndefined();
  });

  it("is emptied on sign-out", () => {
    vi.stubGlobal("window", {});
    remember("k", 1);
    forgetEverything();
    expect(recall("k")).toBeUndefined();
  });

  it("keeps nothing on the server", () => {
    remember("k", 1);
    expect(recall("k")).toBeUndefined();
  });
});
