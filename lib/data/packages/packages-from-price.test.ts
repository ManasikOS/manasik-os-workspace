import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/dal", () => ({ requireUser: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));

import { cheapestPerCurrency } from "./packages-repository";

describe("cheapestPerCurrency", () => {
  it("never compares amounts across currencies", () => {
    expect(
      cheapestPerCurrency([
        { amount: 500000, currency: "LKR" },
        { amount: 4000, currency: "SAR" },
        { amount: 450000, currency: "LKR" },
      ]),
    ).toEqual([
      { amount: 450000, currency: "LKR" },
      { amount: 4000, currency: "SAR" },
    ]);
  });
});
