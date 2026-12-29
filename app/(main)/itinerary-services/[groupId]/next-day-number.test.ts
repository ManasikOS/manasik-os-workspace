import { describe, expect, it } from "vitest";

import { nextItineraryDayNumber } from "./next-day-number";

describe("nextItineraryDayNumber", () => {
  it("starts at day 1", () => {
    expect(nextItineraryDayNumber([])).toBe(1);
  });

  it("does not reuse a taken number after a middle day is deleted", () => {
    expect(nextItineraryDayNumber([{ dayNumber: 1 }, { dayNumber: 3 }])).toBe(4);
  });
});
