import { describe, expect, it } from "vitest";

import { confidencePercent } from "./documents";

describe("confidencePercent", () => {
  it("reads a fraction and a percentage as the same scale", () => {
    expect(confidencePercent(0.94)).toBe(94);
    expect(confidencePercent(1)).toBe(100);
    expect(confidencePercent(94)).toBe(94);
  });

  it("stays within 0 to 100", () => {
    expect(confidencePercent(140)).toBe(100);
    expect(confidencePercent(-3)).toBe(0);
    expect(confidencePercent(Number.NaN)).toBe(0);
  });
});
