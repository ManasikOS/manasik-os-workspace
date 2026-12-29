import { describe, expect, it } from "vitest";

import { safeRedirectPath } from "@/lib/safe-redirect";

describe("safeRedirectPath", () => {
  it("keeps a same-origin path with its query", () => {
    expect(safeRedirectPath("/login?mode=setup")).toBe("/login?mode=setup");
  });

  it.each(["//evil.com", "/\\evil.com", "/\t/evil.com", "/\n\\evil.com", "https://evil.com", "evil.com", "", null])("refuses %j", (path) => {
    expect(safeRedirectPath(path)).toBe("/dashboard");
  });
});
