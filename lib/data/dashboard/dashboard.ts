/**
 * Client-safe pure derivations for the Dashboard — status line wording and
 * KPI trend formatting. No Supabase import (same convention as
 * `lib/data/reports/reports.ts` and `lib/data/finance/finance.ts`).
 *
 * Nothing here computes a number `lib/data/dashboard/dashboard-repository.ts` doesn't
 * already have from the modules that own it — this file only ranks, words
 * and formats those numbers (docs/modules/dashboard-module-implementation-plan.md §7.1).
 */

import { colomboDayBounds, colomboDayKey } from "@/lib/date";
import type { ReportPeriod } from "@/app/(main)/reports/types";
import { percentDelta } from "@/lib/data/reports/reports-period";
import { marginBelowTarget, type ExecutiveSummary, type TrendGranularity } from "@/lib/data/reports/reports";
import type { DashboardKpiId } from "@/lib/data/dashboard/dashboard-layout";
import type { OperationsGroupSummary } from "@/lib/types/operations";
import type { Tone } from "@/lib/ui/tone";
import type { AdminKpi, StatusLine } from "@/lib/types/dashboard";
import { ENGLISH_DASHBOARD_TEXT, type DashboardText } from "@/lib/data/dashboard/dashboard-text";

export type { StatusLine };

/* ── Period selector ──────────────────────────────────────────────────────── */

/**
 * Narrower than Reports' own period set (docs/modules/dashboard-module-implementation-plan.md
 * §6) — no custom range, no comparison-mode picker. Anyone who needs either
 * needs Reports.
 */
export const DASHBOARD_PERIODS = ["THIS_WEEK", "THIS_MONTH", "THIS_QUARTER", "THIS_YEAR"] as const;
export type DashboardPeriod = (typeof DASHBOARD_PERIODS)[number];

export function dashboardPeriodLabel(period: DashboardPeriod, text: DashboardText = ENGLISH_DASHBOARD_TEXT): string {
  return text.t(`periods.${period}`);
}

/**
 * Any unrecognised or absent `?period=` value falls back to `THIS_QUARTER`
 * — short enough windows (`THIS_WEEK`) leave Business Health's revenue
 * trend (§5.8) with too few buckets to read.
 */
export function resolveDashboardPeriod(raw: string | string[] | undefined): DashboardPeriod {
  const value = Array.isArray(raw) ? raw[0] : raw;
  return (DASHBOARD_PERIODS as readonly string[]).includes(value ?? "") ? (value as DashboardPeriod) : "THIS_QUARTER";
}

/** The dashboard's period is a strict subset of Reports' — reuse its resolver as-is. */
export function toReportPeriod(period: DashboardPeriod): ReportPeriod {
  return period;
}

/** A week-long or month-long window reads better bucketed by week; a quarter or year by month. */
export function trendGranularityFor(period: DashboardPeriod): TrendGranularity {
  return period === "THIS_WEEK" || period === "THIS_MONTH" ? "WEEK" : "MONTH";
}

export interface DashboardWindow {
  fromIso: string;
  toIso: string;
}

/**
 * The selected period and the equal-length one before it, on the Colombo calendar. Same rules as Reports' resolver, which
 * reads the server's clock (UTC when deployed) and so starts each day 5.5 hours late.
 */
export function dashboardWindows(period: DashboardPeriod, now: Date): { current: DashboardWindow; previous: DashboardWindow } {
  const DAY_MS = 86_400_000;
  // Calendar arithmetic on the Colombo date held as UTC midnight, so no time zone takes part in it.
  const today = new Date(`${colomboDayKey(now)}T00:00:00.000Z`);
  const year = today.getUTCFullYear();
  const month = today.getUTCMonth();
  const monday = new Date(today.getTime() - ((today.getUTCDay() + 6) % 7) * DAY_MS);
  const [from, to] = {
    THIS_WEEK: [monday, new Date(monday.getTime() + 6 * DAY_MS)],
    THIS_MONTH: [new Date(Date.UTC(year, month, 1)), today],
    THIS_QUARTER: [new Date(Date.UTC(year, month - (month % 3), 1)), today],
    THIS_YEAR: [new Date(Date.UTC(year, 0, 1)), today],
  }[period];

  const window = (first: Date, last: Date): DashboardWindow => ({
    fromIso: colomboDayBounds(first.toISOString().slice(0, 10)).start.toISOString(),
    toIso: colomboDayBounds(last.toISOString().slice(0, 10)).end.toISOString(),
  });
  const previousTo = new Date(from.getTime() - DAY_MS);
  return {
    current: window(from, to),
    previous: window(new Date(previousTo.getTime() - (to.getTime() - from.getTime())), previousTo),
  };
}

/* ── Money in more than one currency ──────────────────────────────────────── */

export function sumByCurrency<T>(rows: T[], currencyOf: (row: T) => string, amountOf: (row: T) => number): Record<string, number> {
  const totals: Record<string, number> = {};
  for (const row of rows) totals[currencyOf(row)] = (totals[currencyOf(row)] ?? 0) + amountOf(row);
  return totals;
}

/** Each currency on its own, never added together: `LKR 2M + USD 500`. LKR comes first. */
export function formatByCurrency(totals: Record<string, number>): string {
  const entries = Object.entries(totals)
    .filter(([, amount]) => amount > 0)
    .sort(([a], [b]) => Number(b === "LKR") - Number(a === "LKR") || a.localeCompare(b));
  if (entries.length === 0) return formatCurrencyLKR(0);
  return entries.map(([currency, amount]) => formatCurrencyCompact(currency, amount)).join(" + ");
}

/* ── KPI deltas ───────────────────────────────────────────────────────────── */

export interface KpiTrend {
  trend: string;
  trendType: "positive" | "neutral" | "negative";
}

/**
 * `current` vs `previous` over equal-length windows, worded for the KPI
 * trend badge `metrics.tsx` already renders. `null` whenever
 * `percentDelta()` itself returns `null` (no prior-period baseline to
 * compare against) — the card then shows no badge at all, never a
 * fabricated "0%".
 */
export function formatKpiDelta(current: number, previous: number, periodLabel: string, text: DashboardText = ENGLISH_DASHBOARD_TEXT): KpiTrend | undefined {
  return kpiTrendFromPercent(percentDelta(current, previous), periodLabel, text);
}

/** The same wording for a delta that is already a percentage (Reports' `revenueDeltaPercent`). */
export function kpiTrendFromPercent(delta: number | null, periodLabel: string, text: DashboardText = ENGLISH_DASHBOARD_TEXT): KpiTrend | undefined {
  if (delta === null) return undefined;
  const rounded = Math.round(delta);
  if (rounded === 0) return { trend: text.t("flatVs", { period: periodLabel }), trendType: "neutral" };
  const sign = rounded > 0 ? "+" : "";
  return {
    trend: text.t("deltaVs", { delta: `${sign}${rounded}`, period: periodLabel }),
    trendType: rounded > 0 ? "positive" : "negative",
  };
}

/* ── Status line ──────────────────────────────────────────────────────────── */

/**
 * The five-second answer to "is everything okay?" — one sentence, always
 * built from counts a panel below can be opened to verify (§5.1). Never an
 * independent computation: every input here is already produced by
 * `dashboard-repository.ts` for the KPI row or the exceptions panels.
 */
export function buildStatusLine(input: {
  groupsAtRiskCount: number;
  groupsBlockedCount: number;
  overdueTaskCount: number;
  overdueBalanceLabel: string | null;
  overdueBalanceAmount: number;
  /** A read behind the briefing, KPI row or rail failed - the line must not claim "All clear" over data it never saw. */
  figuresUnavailable?: boolean;
}, text: DashboardText = ENGLISH_DASHBOARD_TEXT): StatusLine {
  const parts: string[] = [];

  if (input.groupsAtRiskCount > 0) {
    parts.push(text.t("groupsAttention", { count: input.groupsAtRiskCount }));
  }
  if (input.overdueTaskCount > 0) {
    parts.push(text.t("tasksOverdue", { count: input.overdueTaskCount }));
  }
  if (input.overdueBalanceAmount > 0 && input.overdueBalanceLabel) {
    parts.push(text.t("amountOverdue", { amount: input.overdueBalanceLabel }));
  }
  if (input.figuresUnavailable) {
    parts.push(text.t("figuresUnavailable"));
  }

  if (parts.length === 0) {
    return { tone: "success", message: text.t("allClear") };
  }

  const tone: Tone = input.groupsBlockedCount > 0 || input.overdueBalanceAmount > 0 ? "danger" : "warning";
  return { tone, message: parts.join(" · ") };
}

/**
 * Fills a role's KPI row: walks `order`, takes each tile that was built, and
 * stops at `cap`. A tile that was not built (its read was gated off, or it
 * has no builder yet) is skipped so the next one takes its slot — the row
 * shrinks rather than showing a zero it cannot source.
 */
export function selectKpis(
  order: readonly string[],
  built: Readonly<Record<string, AdminKpi | undefined>>,
  cap: number,
): AdminKpi[] {
  const row: AdminKpi[] = [];
  for (const id of order) {
    const tile = built[id];
    if (!tile) continue;
    row.push(tile);
    if (row.length >= cap) break;
  }
  return row;
}

/* ── Money formatting ─────────────────────────────────────────────────────── */

const numberFormatter = new Intl.NumberFormat("en-US");

/** `5_200_000` -> `LKR 5.2M`. Same shape as every other money KPI on the Dashboard. */
export function formatCurrencyCompact(code: string, value: number): string {
  if (!Number.isFinite(value) || value <= 0) return `${code} 0`;
  if (value >= 1_000_000) {
    return `${code} ${(value / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  }
  if (value >= 1_000) {
    return `${code} ${(value / 1_000).toFixed(0)}K`;
  }
  return `${code} ${numberFormatter.format(value)}`;
}

export function formatCurrencyLKR(value: number): string {
  return formatCurrencyCompact("LKR", value);
}

/* ── KPI tiles ────────────────────────────────────────────────────────────── */

/** A figure over the selected period and the comparison window before it. */
export interface PeriodCount {
  current: number;
  previous: number;
}

const INACTIVE_GROUP_STATUSES: ReadonlySet<string> = new Set(["COMPLETED", "CLOSED", "CANCELLED"]);

/**
 * Every KPI tile this render *can* build, keyed by id. Which of them a
 * person sees, and in what order, is `DASHBOARD_KPI_ORDER` + `selectKpis`.
 * This function only answers "what could be built from the reads that ran":
 * a figure whose read did not run arrives here as `null` and is left out of
 * the record — never rendered as a zero it cannot source.
 *
 * Every number is a figure its owning module already derived
 * (`computeOperationsKpis`, `computeExecutiveSummary`, the receivables
 * ledger); this only words and places them.
 */
export function buildKpiCandidates(input: {
  groups: OperationsGroupSummary[];
  /** Live outstanding receivables, per currency. */
  outstandingBalance: Record<string, number>;
  periodLabel: string;
  newInquiries: PeriodCount | null;
  collections: PeriodCount | null;
  /** `computeOperationsKpis().groupsAtRisk`. */
  groupsAtRisk: number;
  /** `computeOperationsKpis().supplierConfirmationsPending`. */
  supplierConfirmationsPending: number;
  /** Incomplete tasks across the groups this person can see. */
  openTaskCount: number;
  /** This person's own open tasks; `null` when they were not read. */
  myOpenTaskCount: number | null;
  /** Overdue milestone amounts, per currency; `null` when the ledger was not read. */
  overdueBalance: Record<string, number> | null;
  /** Pending refunds; `null` when they were not read. */
  refundsPending: number | null;
  /** `null` when the Reports overview was not read. `showMargin` is `reports.viewCostAndMargin`. */
  executive: { summary: ExecutiveSummary; showMargin: boolean } | null;
  /** The visa module's own KPI counts; `null` when the visa queue was not read. */
  visaQueue: { readyToSubmit: number; submittedPending: number; visaIssues: number; issued: number } | null;
  /** The documents module's own KPI counts; `null` when the document queue was not read. */
  documentReview: { awaitingReview: number; missingDocuments: number } | null;
  /** The suppliers module's own per-currency payments-due KPI; `null` when the directory was not read. */
  supplierPayables: { paymentsDueByCurrency: Record<string, number> } | null;
  /** The Quotes page's own counts; `null` when quotes were not read. */
  quotePipeline: { open: number; expiringSoon: number; accepted: number; total: number; acceptRatePercent: number | null } | null;
}, text: DashboardText = ENGLISH_DASHBOARD_TEXT): Partial<Record<DashboardKpiId, AdminKpi>> {
  const { t } = text;
  const kpis: Partial<Record<DashboardKpiId, AdminKpi>> = {};
  const activeGroups = input.groups.filter((g) => !INACTIVE_GROUP_STATUSES.has(g.groupStatus));

  if (input.newInquiries) {
    const trend = formatKpiDelta(input.newInquiries.current, input.newInquiries.previous, t("previousPeriod"), text);
    kpis["new-inquiries"] = {
      id: "new-inquiries",
      title: t("newInquiries"),
      value: String(input.newInquiries.current),
      supportingText: input.periodLabel,
      trend: trend?.trend,
      trendType: trend?.trendType,
      destination: "/leads",
    };
  }

  kpis["active-pilgrims"] = {
    id: "active-pilgrims",
    title: t("activePilgrims"),
    value: String(activeGroups.reduce((sum, g) => sum + g.pilgrimCount, 0)),
    supportingText: t("acrossActiveGroups", { count: activeGroups.length }),
    destination: "/pilgrims",
  };

  const departingSoon = activeGroups.filter((g) => g.daysUntilDeparture >= 0 && g.daysUntilDeparture <= 30);
  kpis["departing-30"] = {
    id: "departing-30",
    title: t("departing30"),
    value: String(departingSoon.reduce((sum, g) => sum + g.pilgrimCount, 0)),
    supportingText: t("acrossDepartureGroups", { count: departingSoon.length }),
    destination: "/departure-groups",
  };

  if (input.collections) {
    const trend = formatKpiDelta(input.collections.current, input.collections.previous, t("previousPeriod"), text);
    kpis["collections-period"] = {
      id: "collections-period",
      title: t("collectionsPeriod", { period: input.periodLabel }),
      value: formatCurrencyLKR(input.collections.current),
      trend: trend?.trend,
      trendType: trend?.trendType,
      destination: "/finance?view=receivables&subview=payments",
    };
    kpis["outstanding-balance"] = {
      id: "outstanding-balance",
      title: t("outstandingBalance"),
      value: formatByCurrency(input.outstandingBalance),
      supportingText: t("asOfNow"),
      // Point-in-time balance - no historical snapshot to diff against, so
      // no delta rather than a fabricated one.
      destination: "/finance?view=receivables&subview=balances",
    };
  }

  const readyCount = departingSoon.filter((g) => g.readinessStatus === "READY").length;
  kpis["group-readiness"] = {
    id: "group-readiness",
    title: t("groupReadiness"),
    value: t("readyCount", { count: readyCount }),
    supportingText: t("next30Departures"),
    destination: "/departure-groups",
  };

  kpis["groups-at-risk"] = {
    id: "groups-at-risk",
    title: t("groupsAtRisk"),
    value: String(input.groupsAtRisk),
    supportingText: t("ofActiveGroups", { count: activeGroups.length }),
    destination: "/operations",
  };

  kpis["open-tasks"] = {
    id: "open-tasks",
    title: t("openTasks"),
    value: String(input.openTaskCount),
    supportingText: t("acrossActive"),
    destination: "/operations",
  };

  kpis["supplier-confirmations-pending"] = {
    id: "supplier-confirmations-pending",
    title: t("supplierConfirmations"),
    value: String(input.supplierConfirmationsPending),
    supportingText: t("awaitingSupplier"),
    destination: "/operations",
  };

  if (input.myOpenTaskCount !== null) {
    kpis["my-open-tasks"] = {
      id: "my-open-tasks",
      title: t("myOpenTasks"),
      value: String(input.myOpenTaskCount),
      supportingText: t("assignedToYou"),
      destination: "/operations",
    };
  }

  kpis["my-groups"] = {
    id: "my-groups",
    title: t("myGroups"),
    value: String(activeGroups.length),
    supportingText: t("activeDepartures"),
    destination: "/departure-groups",
  };

  const upcoming = activeGroups.filter((g) => g.daysUntilDeparture >= 0 && g.capacity > 0);
  const capacity = upcoming.reduce((sum, g) => sum + g.capacity, 0);
  if (capacity > 0) {
    const booked = upcoming.reduce((sum, g) => sum + g.bookedSeats, 0);
    kpis["avg-seat-fill"] = {
      id: "avg-seat-fill",
      title: t("avgSeatFill"),
      value: `${Math.round((booked / capacity) * 100)}%`,
      supportingText: t("acrossUpcomingGroups", { count: upcoming.length }),
      destination: "/departure-groups",
    };
  }

  if (input.overdueBalance !== null) {
    kpis["overdue-balance"] = {
      id: "overdue-balance",
      title: t("overdueBalance"),
      value: formatByCurrency(input.overdueBalance),
      supportingText: t("asOfNow"),
      destination: "/finance?view=receivables&subview=balances",
    };
  }

  if (input.refundsPending !== null) {
    kpis["refunds-pending"] = {
      id: "refunds-pending",
      title: t("refundsPending"),
      value: String(input.refundsPending),
      supportingText: t("awaitingApproval"),
      destination: "/finance?view=receivables&subview=adjustments",
    };
  }

  if (input.visaQueue) {
    // Applications in flight - ready to send or already with the embassy -
    // the visa module's own two counts added, not a new definition of "pending".
    kpis["visa-pending"] = {
      id: "visa-pending",
      title: t("visaPending"),
      value: String(input.visaQueue.readyToSubmit + input.visaQueue.submittedPending),
      supportingText: t("needRework", { count: input.visaQueue.visaIssues }),
      destination: "/visa",
    };
  }

  if (input.documentReview) {
    kpis["docs-awaiting-review"] = {
      id: "docs-awaiting-review",
      title: t("docsAwaiting"),
      value: String(input.documentReview.awaitingReview),
      supportingText: t("missingCount", { count: input.documentReview.missingDocuments }),
      destination: "/documents",
    };
  }

  if (input.supplierPayables) {
    // Per currency, never converted - the largest is the headline and the
    // rest are counted, exactly as the Suppliers page's own KPI card does.
    const entries = Object.entries(input.supplierPayables.paymentsDueByCurrency).sort((a, b) => b[1] - a[1]);
    const [currency, amount] = entries[0] ?? ["LKR", 0];
    const others = Math.max(0, entries.length - 1);
    kpis["supplier-payments-due"] = {
      id: "supplier-payments-due",
      title: t("supplierPaymentsDue"),
      value: formatCurrencyCompact(currency, amount),
      supportingText: others > 0 ? t("moreCurrencies", { count: others }) : t("dueIn14"),
      destination: "/suppliers",
    };
  }

  if (input.quotePipeline) {
    const q = input.quotePipeline;
    kpis["open-quotes"] = {
      id: "open-quotes",
      title: t("openQuotes"),
      value: String(q.open),
      supportingText: t("expiringSoon", { count: q.expiringSoon }),
      destination: "/quotes",
    };
    // Accepted over every quote - the Quotes page's own "Accept rate". With no
    // quotes there is no rate to state, so the tile is absent, not 0%.
    if (q.acceptRatePercent !== null) {
      kpis["quote-booking-rate"] = {
        id: "quote-booking-rate",
        title: t("quoteAcceptRate"),
        value: `${q.acceptRatePercent}%`,
        supportingText: t("quotesAccepted", { accepted: q.accepted, total: q.total }),
        destination: "/quotes",
      };
    }
  }

  if (input.executive) {
    const { summary, showMargin } = input.executive;
    const currencies = Object.keys(summary.revenueByCurrency);

    // Several currencies cannot be added into one honest number - Reports
    // itself shows them separately - so the tile is absent, not wrong.
    if (currencies.length <= 1) {
      const trend = kpiTrendFromPercent(summary.revenueDeltaPercent, t("previousPeriod"), text);
      kpis.revenue = {
        id: "revenue",
        title: t("bookedValuePeriod", { period: input.periodLabel }),
        value: formatCurrencyCompact(currencies[0] ?? "LKR", summary.revenue),
        trend: trend?.trend,
        trendType: trend?.trendType,
        destination: "/reports",
      };
    }

    // `stripGroupCostFields` zeroes supplier cost for a role without
    // `viewCostAndMargin`, which would read as a flattering 100% margin, so
    // the tile is omitted for that role instead of shown wrong.
    if (showMargin) {
      const margin = summary.projectedGrossMarginPercent;
      kpis["gross-margin"] = {
        id: "gross-margin",
        title: t("projectedMargin"),
        value: margin === null ? "\u2014" : `${Math.round(margin)}%`,
        supportingText: t("allGroups"),
        trend: marginBelowTarget(margin) ? t("belowTarget") : undefined,
        trendType: marginBelowTarget(margin) ? "negative" : undefined,
        destination: "/reports",
      };
    }
  }

  return kpis;
}

