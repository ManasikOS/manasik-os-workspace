import { describe, expect, it } from "vitest";

import { resolveComparison, resolvePeriod } from "./reports-period";

// 00:30 on 1 February 2026 in Colombo, still 31 January in UTC.
const NOW = "2026-01-31T19:00:00.000Z";

describe("report periods follow the Colombo calendar", () => {
  it("starts the new month at Colombo midnight", () => {
    expect(resolvePeriod("THIS_MONTH", null, null, NOW)).toMatchObject({
      fromIso: "2026-01-31T18:30:00.000Z",
      toIso: "2026-02-01T18:29:59.999Z",
    });
    expect(resolvePeriod("LAST_MONTH", null, null, NOW)).toMatchObject({
      fromIso: "2025-12-31T18:30:00.000Z",
      toIso: "2026-01-31T18:29:59.999Z",
    });
  });

  it("covers whole Colombo days for a custom range", () => {
    expect(resolvePeriod("CUSTOM", "2026-03-01", "2026-03-02", NOW)).toMatchObject({
      fromIso: "2026-02-28T18:30:00.000Z",
      toIso: "2026-03-02T18:29:59.999Z",
    });
  });

  it("compares with the same number of days just before", () => {
    expect(resolveComparison(resolvePeriod("CUSTOM", "2026-03-01", "2026-03-02", NOW), "PREVIOUS_PERIOD")).toMatchObject({
      fromIso: "2026-02-26T18:30:00.000Z",
      toIso: "2026-02-28T18:29:59.999Z",
    });
  });

  it("keeps the month end last year across a leap day", () => {
    const march = resolvePeriod("CUSTOM", "2025-03-01", "2025-03-31", NOW);
    expect(resolveComparison(march, "SAME_PERIOD_LAST_YEAR")?.fromIso).toBe("2024-02-29T18:30:00.000Z");
  });
});
