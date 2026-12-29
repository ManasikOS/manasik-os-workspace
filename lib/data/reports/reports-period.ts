/**
 * Period and comparison-window resolution — the one file that owns every
 * date boundary in the Reports module (plan D2). Nothing else in `reports/`
 * computes a period start/end.
 *
 * "Previous period" is the immediately preceding window of *equal length* —
 * `This Month` on the 13th compares days 1–13 this month against days 1–13
 * last month, not a partial month against a full one. `Same Period Last
 * Year` shifts the whole window back twelve months instead, which matters
 * more here than in most businesses: Ramadan Umrah only compares sensibly
 * against Ramadan Umrah.
 */

import { addMonths } from "date-fns";

import { colomboDayKey } from "@/lib/date";
import type { ComparisonMode, ReportPeriod, ResolvedPeriod } from "@/app/(main)/reports/types";

const PERIOD_LABELS: Record<ReportPeriod, string> = {
  TODAY: "Today",
  THIS_WEEK: "This Week",
  THIS_MONTH: "This Month",
  THIS_QUARTER: "This Quarter",
  THIS_YEAR: "This Year",
  LAST_MONTH: "Last Month",
  LAST_QUARTER: "Last Quarter",
  CUSTOM: "Custom",
};

export function periodLabel(period: ReportPeriod): string {
  return PERIOD_LABELS[period];
}

/*
 * Every boundary is a Colombo calendar boundary, whatever zone the server runs in. A "wall" date is a `Date` whose UTC fields read as the
 * Colombo clock, so plain UTC arithmetic works on it; Sri Lanka has no daylight saving, so the offset is constant.
 */
const COLOMBO_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

export function toColomboWall(instant: Date | string): Date {
  return new Date(new Date(instant).getTime() + COLOMBO_OFFSET_MS);
}

/** The instant at which the given Colombo day begins. Month and day may overflow, as in `Date.UTC`. */
export function colomboDayStart(year: number, month: number, day: number): Date {
  return new Date(Date.UTC(year, month, day) - COLOMBO_OFFSET_MS);
}

/** From the start of the first day to the last millisecond before `next` begins. */
function range(from: Date, next: Date, label: string): ResolvedPeriod {
  return { fromIso: from.toISOString(), toIso: new Date(next.getTime() - 1).toISOString(), label };
}

/** Resolves the active period into an inclusive `[fromIso, toIso]` window of Colombo days. */
export function resolvePeriod(
  period: ReportPeriod,
  customFrom: string | null,
  customTo: string | null,
  nowIso: string,
): ResolvedPeriod {
  const wall = toColomboWall(nowIso);
  const y = wall.getUTCFullYear();
  const m = wall.getUTCMonth();
  const d = wall.getUTCDate();
  const monday = d - ((wall.getUTCDay() + 6) % 7);
  const quarter = m - (m % 3);
  const tomorrow = colomboDayStart(y, m, d + 1);
  const thisMonth = () => range(colomboDayStart(y, m, 1), tomorrow, "This Month");
  const dayOf = (value: string) => {
    const [year, month, day] = colomboDayKey(value).split("-").map(Number);
    return { year, month: month - 1, day };
  };

  switch (period) {
    case "TODAY":
      return range(colomboDayStart(y, m, d), tomorrow, "Today");
    case "THIS_WEEK":
      return range(colomboDayStart(y, m, monday), colomboDayStart(y, m, monday + 7), "This Week");
    case "THIS_MONTH":
      return thisMonth();
    case "THIS_QUARTER":
      return range(colomboDayStart(y, quarter, 1), tomorrow, "This Quarter");
    case "THIS_YEAR":
      return range(colomboDayStart(y, 0, 1), tomorrow, "This Year");
    case "LAST_MONTH":
      return range(colomboDayStart(y, m - 1, 1), colomboDayStart(y, m, 1), "Last Month");
    case "LAST_QUARTER":
      return range(colomboDayStart(y, quarter - 3, 1), colomboDayStart(y, quarter, 1), "Last Quarter");
    case "CUSTOM": {
      const from = customFrom ? dayOf(customFrom) : { year: y, month: m, day: 1 };
      const to = customTo ? dayOf(customTo) : { year: y, month: m, day: d };
      return range(colomboDayStart(from.year, from.month, from.day), colomboDayStart(to.year, to.month, to.day + 1), "Custom Range");
    }
    default:
      return thisMonth();
  }
}

/** Same Colombo wall time one year earlier; 29 February becomes 28 February. */
function yearBefore(iso: string): string {
  const wall = toColomboWall(iso);
  const month = wall.getUTCMonth();
  wall.setUTCFullYear(wall.getUTCFullYear() - 1);
  if (wall.getUTCMonth() !== month) wall.setUTCDate(0);
  return new Date(wall.getTime() - COLOMBO_OFFSET_MS).toISOString();
}

/**
 * The comparison window for `mode` against `resolved`. `null` for `NONE` —
 * callers must treat that as "do not show a delta", not "delta is zero".
 */
export function resolveComparison(
  resolved: ResolvedPeriod,
  mode: ComparisonMode,
): (ResolvedPeriod & { label: string }) | null {
  if (mode === "NONE") return null;

  if (mode === "SAME_PERIOD_LAST_YEAR") {
    return { fromIso: yearBefore(resolved.fromIso), toIso: yearBefore(resolved.toIso), label: "Same Period Last Year" };
  }

  // PREVIOUS_PERIOD: shift the whole window back by its own number of days, so a
  // partial "This Month" never gets compared against a full prior month.
  const from = new Date(resolved.fromIso).getTime();
  const dayNumber = (iso: string) => Math.floor(toColomboWall(iso).getTime() / DAY_MS);
  const days = Math.max(dayNumber(resolved.toIso) - dayNumber(resolved.fromIso), 0) + 1;
  return range(new Date(from - days * DAY_MS), new Date(from), "Previous Period");
}

/** `+14%` / `−8%` / `—` when the baseline is zero or comparison is off. */
export function percentDelta(current: number, previous: number | null): number | null {
  if (previous === null) return null;
  if (previous === 0) return current === 0 ? 0 : null;
  return ((current - previous) / Math.abs(previous)) * 100;
}

export function addMonthsIso(iso: string, months: number): string {
  return addMonths(new Date(iso), months).toISOString();
}
