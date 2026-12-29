import { describe, expect, it } from "vitest";

import { mobileToWaId } from "./phone";

describe("mobileToWaId", () => {
  it("adds the country code to a local number only", () => {
    expect(mobileToWaId("0771234567")).toBe("94771234567");
    expect(mobileToWaId("771234567")).toBe("94771234567");
    expect(mobileToWaId("+94 77 123 4567")).toBe("94771234567");
    expect(mobileToWaId("501234567", "971")).toBe("971501234567");
  });

  it("keeps a foreign number's own country code", () => {
    expect(mobileToWaId("+971 50 123 4567")).toBe("971501234567");
    expect(mobileToWaId("00966501234567")).toBe("966501234567");
  });
});
