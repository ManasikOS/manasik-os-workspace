import { describe, expect, it } from "vitest";

import { capAllocations } from "./allocate-payment";

const deposit = { id: "a", sequence: 1, amount: 300, paid_amount: 0 };
const final = { id: "b", sequence: 2, amount: 700, paid_amount: 100 };

describe("capAllocations", () => {
  it("never applies more than the money received", () => {
    expect(capAllocations([final, deposit], 400)).toEqual([
      { milestoneId: "a", amount: 300 },
      { milestoneId: "b", amount: 100 },
    ]);
  });

  it("drops an instalment the money does not reach", () => {
    expect(capAllocations([deposit, final], 250.5)).toEqual([{ milestoneId: "a", amount: 250.5 }]);
  });

  it("never applies more than an instalment still owes", () => {
    expect(capAllocations([final], 5000)).toEqual([{ milestoneId: "b", amount: 600 }]);
  });
});
