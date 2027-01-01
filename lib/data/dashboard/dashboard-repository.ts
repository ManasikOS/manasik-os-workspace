/**
 * Server-only reads for the Dashboard (`/dashboard`).
 *
 * Deliberately builds on the same fact-producing calls every other module's
 * page already makes rather than a fresh query surface:
 *  - `buildOperationsSnapshot()` (Operations) for today's tasks and the
 *    upcoming-departures readiness figures.
 *  - `loadLeadStore()` (Leads) for the pipeline funnel and attention items.
 *  - `loadFinanceReceivables()` / `loadFinancePayments()` /
 *    `loadRefundsPendingSummary()` (Finance) for collections.
 *
 * Each section is capability-gated the same way its owning module gates it —
 * a role with no Finance access gets `collections: null` rather than a
 * zeroed-out block, and Leads figures are simply omitted from the KPI row
 * for a role with no Leads access — so this file adds no new access rules,
 * it only assembles ones that already exist.
 */

import type { DashboardKpiId } from "@/lib/data/dashboard/dashboard-layout";
import type { AdminKpi } from "@/lib/types/dashboard";
import { payTotals } from "@/lib/data/payroll/payroll";
import { loadDashboardPayroll, type DashboardPayroll } from "@/lib/data/payroll/payroll-repository";
import "server-only";

import { cookies } from "next/headers";

import type { DashboardCapabilities } from "@/lib/access/dashboard-access";
import type { StaffRole } from "@/lib/access/departure-groups-access";
import { buildOperationsSnapshot } from "@/lib/data/operations/operations-repository";
import { computeOperationsKpis } from "@/lib/data/operations/operations";
import { loadAssignedGroupIds, loadTasksForStaff, type StaffTaskWithGroup } from "@/lib/data/team/team-repository";
import { loadLeadDashboardFacts, loadQuoteDashboardFacts, type DashboardLeadFacts } from "@/lib/data/leads/leads-repository";
import { getCopilotDailySummary, listAgencyOpenProposals } from "@/lib/data/departure-groups/departure-groups-agent";
import {
  loadFinancePayments,
  loadFinanceReceivables,
  loadRefundsPendingSummary,
} from "@/lib/data/finance/finance-repository";
import {
  loadReportsFinanceSnapshot,
  loadReportsOverviewSnapshot,
  loadReportsSalesSnapshot,
} from "@/lib/data/reports/reports-repository";
import { buildRevenueTrend, computeExecutiveSummary } from "@/lib/data/reports/reports";
import { buildCollectionsSummary, buildReceivablesAging, buildPackageProfitability } from "@/lib/data/reports/reports-finance";
import { buildLeadFunnel, buildLeadSourcePerformance } from "@/lib/data/reports/reports-sales";
import {
  dashboardPeriodLabel,
  buildStatusLine,
  selectKpis,
  buildKpiCandidates,
  dashboardWindows,
  formatByCurrency,
  sumByCurrency,
  type PeriodCount,
  toReportPeriod,
  type DashboardPeriod,
} from "@/lib/data/dashboard/dashboard";
import {
  blockersForRole,
  buildAttentionItems,
  deadlineLabel,
  departsIn,
  isAwaitingDeparture,
  needsDepartureRecord,
} from "@/lib/data/dashboard/dashboard-work";
import { dateLocale, ENGLISH_DASHBOARD_TEXT, type DashboardText } from "@/lib/data/dashboard/dashboard-text";
import { planDashboardFetch } from "@/lib/data/dashboard/dashboard-fetch-plan";
import {
  DASHBOARD_KPI_CAP,
  resolveDashboardKpiOrder,
  type DashboardPanelId,
} from "@/lib/data/dashboard/dashboard-layout";
import { buildSeatPacePoints } from "@/lib/data/dashboard/dashboard-pace";
import { DEFAULT_REPORT_FILTERS, type ReportFilters } from "@/app/(main)/reports/types";
import type { OperationsGroupSummary } from "@/lib/types/operations";
import { buildDocumentReview } from "@/lib/data/dashboard/dashboard-documents";
import { buildQuotePipeline } from "@/lib/data/dashboard/dashboard-quotes";
import { buildSupplierPayables } from "@/lib/data/dashboard/dashboard-suppliers";
import { toSupplierListItems } from "@/lib/data/suppliers/suppliers";
import { loadSupplierDirectory } from "@/lib/data/suppliers/suppliers-repository";
import { buildVisaQueue } from "@/lib/data/dashboard/dashboard-visa";
import { toDocumentListItems } from "@/lib/data/documents/documents";
import { loadDocumentQueue } from "@/lib/data/documents/documents-repository";
import { toVisaListItems } from "@/lib/data/visa/visa";
import { loadVisaQueue } from "@/lib/data/visa/visa-repository";
import { reportHandledError } from "@/lib/observability/report-error";
import { createClient } from "@/lib/supabase/server";
import { COLOMBO_TZ, colomboDayBounds, colomboDayKey } from "@/lib/date";

import type {
  ApprovalsSummary,
  BusinessHealthData,
  DashboardData,
  LeadAttentionMetric,
  MyDayData,
  MyDayTask,
  PipelineData,
  TodayItem,
  UpcomingDepartureGroup,
} from "@/lib/types/dashboard";

async function db() {
  return createClient(await cookies());
}

const numberFormatter = new Intl.NumberFormat("en-US");

function formatExact(currency: string, value: number): string {
  return `${currency} ${numberFormatter.format(Math.round(value))}`;
}

function formatters(locale: string) {
  return {
    date: new Intl.DateTimeFormat(dateLocale(locale, "en-GB"), { day: "2-digit", month: "short", timeZone: COLOMBO_TZ }),
    dateYear: new Intl.DateTimeFormat(dateLocale(locale, "en-GB"), { day: "2-digit", month: "short", year: "numeric", timeZone: COLOMBO_TZ }),
    time: new Intl.DateTimeFormat(dateLocale(locale, "en-US"), { hour: "numeric", minute: "2-digit", timeZone: COLOMBO_TZ }),
  };
}

function isWithinIso(iso: string, fromIso: string, toIso: string): boolean {
  const t = new Date(iso).getTime();
  return t >= new Date(fromIso).getTime() && t <= new Date(toIso).getTime();
}

/* ── KPIs ─────────────────────────────────────────────────────────────────── */

/** `previous` is `null` whenever the underlying data isn't a periodic figure (no delta to show). */
/* ── My Day ───────────────────────────────────────────────────────────────── */

/**
 * A personal work queue, not the agency-wide task list the old
 * `todays-operation.tsx` rendered (§5.3) — sourced from
 * `loadTasksForStaff(staffId)`, which filters on real `owner_id`, not a
 * name match. `groupDaysById` enriches each row with the group's
 * `daysUntilDeparture` from the Operations snapshot already loaded for this
 * render, so overdue tasks can sort by "which departure this bites first"
 * rather than by raw due date alone.
 */
function buildMyDay(input: {
  tasks: StaffTaskWithGroup[];
  groupDaysById: Map<string, number>;
  nowMs: number;
  unassignedCount: number | null;
}, text: DashboardText): MyDayData {
  const format = formatters(text.locale);
  const endOfToday = colomboDayBounds(colomboDayKey(new Date(input.nowMs))).end;

  const rows: MyDayTask[] = input.tasks.map((t) => {
    const dueMs = new Date(t.due_at).getTime();
    const overdue = dueMs < input.nowMs;
    const dueLabel = overdue
      ? text.t("overdueSince", { day: format.date.format(new Date(t.due_at)) })
      : text.t("due", { day: (dueMs <= endOfToday.getTime() ? format.time : format.date).format(new Date(t.due_at)) });

    return {
      id: t.id,
      title: t.title,
      groupId: t.departure_group_id,
      groupName: t.group_name,
      dueAt: t.due_at,
      dueLabel,
      daysUntilDeparture: input.groupDaysById.get(t.departure_group_id) ?? null,
    };
  });

  const overdue = rows
    .filter((r) => new Date(r.dueAt).getTime() < input.nowMs)
    .sort((a, b) => (a.daysUntilDeparture ?? Infinity) - (b.daysUntilDeparture ?? Infinity));
  const dueToday = rows
    .filter((r) => {
      const t = new Date(r.dueAt).getTime();
      return t >= input.nowMs && t <= endOfToday.getTime();
    })
    .sort((a, b) => new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime());
  const upcoming = rows
    .filter((r) => new Date(r.dueAt).getTime() > endOfToday.getTime())
    .sort((a, b) => new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime());

  return { overdue, dueToday, upcoming, unassignedCount: input.unassignedCount };
}

/* ── Departures ───────────────────────────────────────────────────────────── */

/** The next three to leave, then up to three whose date passed with no departure recorded. */
function buildDepartureGroups(groups: OperationsGroupSummary[], role: StaffRole, text: DashboardText): UpcomingDepartureGroup[] {
  const format = formatters(text.locale);
  const upcoming = groups.filter(isAwaitingDeparture).sort((a, b) => a.daysUntilDeparture - b.daysUntilDeparture);
  const passed = groups.filter(needsDepartureRecord).sort((a, b) => b.daysUntilDeparture - a.daysUntilDeparture);

  return [...upcoming.slice(0, 3), ...passed.slice(0, 3)].map((g) => {
    const datePassed = g.daysUntilDeparture < 0;
    const top = datePassed ? undefined : [...g.blockers].sort((a, b) => Number(b.overdue) - Number(a.overdue))[0];
    return {
      id: g.id,
      name: g.groupName,
      departureLabel: g.departureDate ? format.dateYear.format(new Date(g.departureDate)) : text.t("noDate"),
      countdownDays: g.daysUntilDeparture,
      countdownLabel: datePassed ? text.t("datePassed") : departsIn(g.daysUntilDeparture, text),
      datePassed,
      bookedSeats: g.bookedSeats,
      totalCapacity: g.capacity,
      pilgrimCount: g.pilgrimCount,
      readiness: {
        documents: { completed: Math.max(g.pilgrimCount - g.documentsMissingCount, 0), total: g.pilgrimCount },
        visas: { completed: Math.max(g.pilgrimCount - g.visaPendingCount, 0), total: g.pilgrimCount },
        overdueBookings: g.paymentsOverdueCount,
      },
      blocker: top
        ? { problem: top.title, action: top.actionLabel, href: top.href, owner: top.owner, deadline: top.dueAt ? deadlineLabel(top, text) : null }
        : null,
      // A guide wants the run sheet; everyone else the group's overview.
      destination: role === "GUIDE" ? `/departure-groups/${g.id}?tab=guide` : `/departure-groups/${g.id}`,
    };
  });
}

/* ── Lead attention ───────────────────────────────────────────────────────── */

/**
 * Feeds two rows into the Attention Rail (§5.4). The funnel and top-source
 * insight this function used to compute as well were never rendered by any
 * component past Phase 0 — Pipeline (§5.9) now covers that ground properly,
 * on `buildLeadFunnel()` / `buildLeadSourcePerformance()` from Reports,
 * which carry real stage-to-stage conversion instead of a percentage
 * against "New" alone.
 */
function buildLeadAttention(leads: DashboardLeadFacts[], nowMs: number) {
  const working = leads.filter((l) => !["LOST", "POSTPONED", "DUPLICATE", "SPAM"].includes(l.stage));

  const unassigned = working.filter((l) => !l.assigned_to_id).length;
  const notContacted24h = working.filter(
    (l) => (l.stage === "NEW_LEAD" || l.stage === "CONTACTED") && (!l.last_contacted_at || nowMs - new Date(l.last_contacted_at).getTime() > 24 * 60 * 60 * 1000),
  ).length;

  const items: LeadAttentionMetric[] = [
    { id: "lat-unassigned", title: "New inquiries unassigned", count: unassigned, severity: "critical", destination: "/leads?status=unassigned" },
    { id: "lat-not-contacted", title: "Leads not contacted within 24 hours", count: notContacted24h, severity: "warning", destination: "/leads?status=overdue_contact" },
  ];

  return { items };
}

/* ── Main entry point ─────────────────────────────────────────────────────── */

/** The first instant, Colombo time (UTC+5:30), of the month 11 months before this one. */
function trailingYearStart(nowMs: number): string {
  const offsetMs = 5.5 * 60 * 60 * 1000;
  const wall = new Date(nowMs + offsetMs);
  return new Date(Date.UTC(wall.getUTCFullYear(), wall.getUTCMonth() - 11, 1) - offsetMs).toISOString();
}

/** The optional reads a Dashboard render can make; each can fail without taking the page down. */
type DashboardRead =
  | "leads"
  | "receivables"
  | "payments"
  | "refunds"
  | "myTasks"
  | "proposals"
  | "copilot"
  | "financeReport"
  | "salesReport"
  | "overview"
  | "visaQueue"
  | "documentQueue"
  | "supplierDirectory"
  | "quotes"
  | "payroll";

/** HR's tiles. Money is in the agency's currency. */
function buildPayrollKpis(payroll: DashboardPayroll, nowIso: string): Partial<Record<DashboardKpiId, AdminKpi>> {
  const { currency, runs, staff, fees } = payroll;
  const totals = payTotals(runs, currency, nowIso);
  const money = (amount: number) => formatByCurrency({ [currency]: amount });
  const salaried = staff.filter((s) => s.monthlySalary > 0);
  const tile = (id: DashboardKpiId, title: string, value: string, supportingText: string, destination: string) => ({
    [id]: { id, title, value, supportingText, destination },
  });
  return {
    ...tile("pay-awaiting", "Waiting for Finance", money(totals.awaitingPayment), `${totals.runsAwaiting} pay run(s)`, "/payroll"),
    ...tile("pay-paid-year", "Paid this year", money(totals.paidThisYear), "Salaries and trip fees", "/payroll"),
    ...tile(
      "salary-bill",
      "Monthly salaries",
      money(salaried.reduce((sum, s) => sum + s.monthlySalary, 0)),
      `${salaried.length} of ${staff.length} staff`,
      "/payroll?tab=salaries",
    ),
    ...tile(
      "unpriced-trips",
      "Trips without a fee",
      String(fees.filter((f) => f.amount === null).length),
      "Guide assignments",
      "/payroll?tab=trips",
    ),
  };
}

export async function loadDashboardData(
  role: StaffRole,
  staffId: string | null,
  agencyId: string | null,
  period: DashboardPeriod,
  /**
   * The signed-in person's resolved capabilities — base role plus any
   * custom-role overrides (`getCurrentDashboardCapabilities()`). Taken as an
   * argument rather than derived from `role` so a custom role's restrictions
   * decide what is *fetched*, not just what is shown.
   */
  caps: DashboardCapabilities,
  /**
   * The blocks this person's page will actually render
   * (`visibleBlocks(resolveDashboardLayout(role), caps)`). A read no visible
   * block consumes is not made — see `planDashboardFetch`.
   */
  blocks: readonly DashboardPanelId[],
  text: DashboardText = ENGLISH_DASHBOARD_TEXT,
): Promise<DashboardData> {
  const supabase = await db();
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();

  // Drives L1 KPI deltas and L3 trend charts (§6) — L2 panels stay pinned
  // to "this calendar month" / "live", never the selector.
  const { current: kpiWindow, previous: comparisonWindow } = dashboardWindows(period, new Date(nowMs));
  const periodLabel = dashboardPeriodLabel(period, text);
  // Business Health / Pipeline / Team Performance read the same six-filter
  // shape Reports itself resolves from `searchParams` — the dashboard just
  // has no branch/journey/package/group filters of its own to set.
  const reportFilters: ReportFilters = { ...DEFAULT_REPORT_FILTERS, period: toReportPeriod(period) };

  const financeCan = caps.finance;
  const reportsCan = caps.reports;

  // `staff_group_assignments` scoping, not a name match — see the comment on
  // `loadActiveStore()` in `lib/data/operations/operations-repository.ts`.
  const assignedGroupIds =
    role === "GUIDE" && staffId ? await loadAssignedGroupIds(supabase, staffId) : [];

  // Which optional reads a visible block actually consumes. A skipped read
  // resolves `null` ("not asked for"), and every figure derived from it below
  // keys off that `null` — not off the capability — so a skipped read can
  // never be mistaken for a real zero.
  const plan = planDashboardFetch(blocks, caps, { staffId, agencyId }, resolveDashboardKpiOrder(role));

  // One failed optional read must not blank the landing page. A failure is
  // logged and reported, the read resolves `null` ("unknown", exactly like a
  // skipped read), and the blocks that depend on it are marked in
  // `blockErrors` below. The Operations snapshot is deliberately NOT
  // wrapped: every block and the status line build on it, so without it
  // there is nothing honest to show and the route's own error boundary
  // takes over.
  const failed = new Set<DashboardRead>();
  const read = async <T>(name: DashboardRead, wanted: boolean, run: () => Promise<T>): Promise<T | null> => {
    if (!wanted) return null;
    try {
      return await run();
    } catch (error) {
      failed.add(name);
      console.error(`[dashboard] the "${name}" read failed; the blocks that need it degrade and the page still renders:`, error);
      reportHandledError(`dashboard.${name}`, error, { agencyId: agencyId ?? undefined });
      return null;
    }
  };

  const [snapshot, leadFacts, receivables, payments, refundsPending, myTasksRead, openProposals, copilotToday, financeReport, salesReport, overview, visaQueue, documentReview, supplierPayables, quotePipeline, payroll] =
    await Promise.all([
      buildOperationsSnapshot(supabase, role, assignedGroupIds, caps.departureGroups),
      read("leads", plan.leads, () => loadLeadDashboardFacts(supabase)),
      read("receivables", plan.receivables, () => loadFinanceReceivables(supabase, financeCan)),
      read("payments", plan.payments, () => loadFinancePayments(supabase)),
      read("refunds", plan.refunds, () => loadRefundsPendingSummary(supabase)),
      staffId ? read("myTasks", plan.myTasks, () => loadTasksForStaff(supabase, staffId)) : Promise.resolve(null),
      agencyId ? read("proposals", plan.proposals, () => listAgencyOpenProposals(agencyId, supabase)) : Promise.resolve(null),
      agencyId ? read("copilot", plan.proposals, () => getCopilotDailySummary(agencyId, supabase)) : Promise.resolve(null),
      // Business Health (§5.8) - gated on `viewFinance` alone since every
      // figure it shows (revenue, bookings, collections, receivables,
      // margin) is finance-flavoured; `viewCostAndMargin` narrows the
      // margin tab specifically, below.
      read("financeReport", plan.financeReport, () => loadReportsFinanceSnapshot(
        supabase,
        // Its trend spans a fixed 12 months, whatever the selector says.
        { ...reportFilters, period: "CUSTOM", customFrom: trailingYearStart(nowMs), customTo: nowIso },
        nowIso,
        reportsCan,
      )),
      // Pipeline (§5.9).
      read("salesReport", plan.salesReport, () => loadReportsSalesSnapshot(supabase, reportFilters, nowIso)),
      // Revenue / Gross Margin tiles - Reports' own executive summary, never a re-derivation.
      read("overview", plan.overview, () => loadReportsOverviewSnapshot(supabase, reportFilters, nowIso, reportsCan)),
      // Visa queue - the visa module's own rows and derivations, trimmed to group-level counts.
      read("visaQueue", plan.visaQueue, async () => buildVisaQueue(toVisaListItems(await loadVisaQueue(supabase), nowIso), text)),
      // Document review - the Documents module's own rows and derivations, trimmed to group-level counts.
      read("documentQueue", plan.documents, async () =>
        buildDocumentReview(toDocumentListItems(await loadDocumentQueue(supabase), nowIso), text),
      ),
      // Supplier payables - the directory view, with the person's own capabilities
      // so the loader itself strips amounts they may not see.
      read("supplierDirectory", plan.suppliers, async () =>
        buildSupplierPayables(toSupplierListItems(await loadSupplierDirectory(supabase, caps.suppliers)), nowIso),
      ),
      // Quote tiles - a column-limited read of lead_quotes, counted with the Quotes page's own rules.
      read("quotes", plan.quotes, async () => buildQuotePipeline(await loadQuoteDashboardFacts(supabase), nowIso)),
      read("payroll", plan.payroll, () => loadDashboardPayroll(supabase, role === "GUIDE" ? staffId : null)),
    ]);

  const myTasks = myTasksRead ?? [];

  const leads = leadFacts ?? [];

  const receivableRows = receivables ?? [];
  const outstandingBalance = sumByCurrency(receivableRows, (r) => r.currency, (r) => r.outstanding_balance);
  // `overdue_amount` is the unpaid part of milestones past due (Finance's own definition), not the whole balance.
  const overdueBalance = sumByCurrency(receivableRows, (r) => r.currency, (r) => Number(r.overdue_amount));
  const overdueTotal = Object.values(overdueBalance).reduce((sum, amount) => sum + amount, 0);

  const sumCompletedPayments = (fromIso: string, toIso: string): number =>
    payments
      ?.filter((p) => p.status === "COMPLETED" && isWithinIso(p.paid_at, fromIso, toIso))
      .reduce((sum, p) => sum + p.amount, 0) ?? 0;

  const collectionsKpi: PeriodCount | null = payments
    ? {
        current: sumCompletedPayments(kpiWindow.fromIso, kpiWindow.toIso),
        previous: sumCompletedPayments(comparisonWindow.fromIso, comparisonWindow.toIso),
      }
    : null;

  const newInquiriesKpi: PeriodCount | null =
    leadFacts
      ? {
          current: leads.filter((l) => isWithinIso(l.created_at, kpiWindow.fromIso, kpiWindow.toIso)).length,
          previous: leads.filter((l) => isWithinIso(l.created_at, comparisonWindow.fromIso, comparisonWindow.toIso)).length,
        }
      : null;

  const collections = blocks.includes("collections") && receivables && payments && !failed.has("refunds")
    ? {
        due7Days: formatByCurrency(
          sumByCurrency(
            receivables.filter((r) => r.next_due_at && new Date(r.next_due_at).getTime() <= nowMs + 7 * 24 * 60 * 60 * 1000 && new Date(r.next_due_at).getTime() >= nowMs),
            (r) => r.currency,
            (r) => Math.min(r.outstanding_balance, r.next_milestone_amount ?? r.outstanding_balance),
          ),
        ),
        overdue: formatByCurrency(overdueBalance),
        pendingRefundsCount: refundsPending?.count ?? 0,
        records: receivables
          .filter((r) => r.outstanding_balance > 0)
          .sort(
            (a, b) =>
              Number(b.overdue_milestone_count > 0) - Number(a.overdue_milestone_count > 0) ||
              (a.next_due_at ?? "9999").localeCompare(b.next_due_at ?? "9999"),
          )
          .slice(0, 5)
          .map((r) => {
            const overdue = r.overdue_milestone_count > 0;
            const due = Math.min(
              r.outstanding_balance,
              (overdue ? Number(r.overdue_amount) : r.next_milestone_amount) || r.outstanding_balance,
            );
            return {
              id: r.booking_id,
              pilgrimName: r.primary_contact_name,
              groupName: r.group_name,
              amount: formatExact(r.currency, due),
              remaining: due < r.outstanding_balance ? formatExact(r.currency, r.outstanding_balance) : null,
              statusLabel: text.t(overdue ? "overdue" : "upcoming"),
              dueDate: r.next_due_at ? formatters(text.locale).date.format(new Date(r.next_due_at)) : text.t("noDueDate"),
              severity: (overdue ? "critical" : "warning") as "critical" | "warning",
              phone: r.primary_contact_phone,
            };
          }),
      }
    : null;

  // `computeOperationsKpis()` is Operations' own derivation — reused here
  // rather than re-defining "at risk" or "supplier confirmations pending" a
  // second time (the plan's core rule, §7 and §5.4).
  const opsKpis = computeOperationsKpis(snapshot);

  const activeGroupsForStatus = snapshot.groups.filter(
    (g) => g.groupStatus !== "COMPLETED" && g.groupStatus !== "CLOSED" && g.groupStatus !== "CANCELLED",
  );
  const overdueTaskCount = snapshot.tasks.filter(
    (t) => t.status !== "COMPLETE" && (t.status === "OVERDUE" || new Date(t.dueAt).getTime() < nowMs),
  ).length;
  const statusLine = buildStatusLine({
    groupsAtRiskCount: opsKpis.groupsAtRisk,
    groupsBlockedCount: activeGroupsForStatus.filter((g) => g.readinessStatus === "BLOCKED").length,
    overdueTaskCount,
    overdueBalanceLabel: receivables ? formatByCurrency(overdueBalance) : null,
    overdueBalanceAmount: overdueTotal,
    figuresUnavailable: (
      ["leads", "receivables", "payments", "refunds", "myTasks", "overview", "visaQueue", "documentQueue", "supplierDirectory", "quotes", "payroll"] as const
    ).some((name) => failed.has(name)),
  }, text);

  const leadAttention = leadFacts ? buildLeadAttention(leads, nowMs) : { items: [] as LeadAttentionMetric[] };

  const groupDaysById = new Map(snapshot.groups.map((g) => [g.id, g.daysUntilDeparture]));
  const myDay = buildMyDay({
    tasks: myTasks,
    groupDaysById,
    nowMs,
    unassignedCount: role === "ADMIN" || role === "CEO" ? opsKpis.unassignedWork : null,
  }, text);

  const attention = buildAttentionItems({
    groups: snapshot.groups,
    role,
    leadItems: leadAttention.items,
    refundsPending: refundsPending ? refundsPending.count : null,
  }, text);

  const today: TodayItem[] = [];
  const groupsNeedingAttention = caps.departureGroups.viewModule
    ? snapshot.groups.filter((g) => isAwaitingDeparture(g) && blockersForRole(g, role).length > 0).length
    : 0;
  if (groupsNeedingAttention > 0) {
    today.push({
      id: "groups",
      value: String(groupsNeedingAttention),
      label: text.t("todayGroups", { count: groupsNeedingAttention }),
      href: "/departure-groups?view=needs-attention",
      tone: "warning",
    });
  }
  // A guide's count is their own work; an operations viewer gets the team's.
  const teamTasks = caps.operations.viewModule && role !== "GUIDE";
  const taskCount = teamTasks ? overdueTaskCount : myDay.overdue.length;
  if (taskCount > 0) {
    today.push({
      id: "tasks",
      value: String(taskCount),
      label: teamTasks ? text.t("todayTeamTasks", { count: taskCount }) : text.t("todayMyTasks"),
      href: teamTasks ? "/operations?tab=tasks&saved=Overdue" : "#my-tasks",
      tone: "warning",
    });
  }
  if (receivables && overdueTotal > 0) {
    today.push({
      id: "overdue",
      value: formatByCurrency(overdueBalance),
      label: text.t("todayOverdue"),
      href: "/finance?view=receivables&subview=balances",
      tone: "danger",
    });
  }

  const approvals: ApprovalsSummary | null = openProposals
    ? { totalCount: openProposals.length, top: openProposals.slice(0, 3) }
    : null;

  const businessHealth: BusinessHealthData | null = financeReport
    ? {
        revenueTrend: buildRevenueTrend(
          financeReport.bookings,
          financeReport.payments,
          // A fixed 12 months: the selected period can be a day old, which is no trend at all.
          trailingYearStart(nowMs),
          nowIso,
          "MONTH",
        ),
        fromIso: trailingYearStart(nowMs),
        toIso: nowIso,
        collections: buildCollectionsSummary(financeReport.bookings, financeReport.payments, financeReport.groups),
        receivablesAging: buildReceivablesAging(financeReport.milestones, nowIso, financeReport.groups),
        margin: reportsCan.viewCostAndMargin ? buildPackageProfitability(financeReport.groups) : null,
      }
    : null;

  const pipeline: PipelineData | null = salesReport
    ? {
        funnel: buildLeadFunnel(salesReport.leads),
        topSources: buildLeadSourcePerformance(salesReport.leads).slice(0, 3),
      }
    : null;

  // Seat Fill Pace (§5.6) — scoped by the same `activeGroupsForStatus` list
  // every other panel uses, so a GUIDE sees only their assigned groups here
  // too, with no extra gating needed.
  const seatPace = buildSeatPacePoints(activeGroupsForStatus);

  const blockErrors: DashboardData["blockErrors"] = {};
  const markFailed = (id: DashboardPanelId, ...reads: DashboardRead[]) => {
    if (blocks.includes(id) && reads.some((name) => failed.has(name))) blockErrors[id] = true;
  };
  markFailed("collections", "receivables", "payments", "refunds");
  markFailed("quotes-expiring", "quotes");
  markFailed("supplier-payables", "supplierDirectory");
  markFailed("approvals", "proposals");
  markFailed("revenue-trend", "financeReport");
  markFailed("pipeline", "salesReport");
  markFailed("my-day", "myTasks");
  markFailed("visa-queue", "visaQueue");
  markFailed("document-review", "documentQueue");
  markFailed("payroll-cost", "payroll");
  markFailed("pay-runs", "payroll");
  markFailed("earnings", "payroll");

  return {
    statusLine,
    blockErrors,
    kpis: selectKpis(
      resolveDashboardKpiOrder(role),
      { ...(payroll ? buildPayrollKpis(payroll, nowIso) : {}), ...buildKpiCandidates({
        groups: snapshot.groups,
        outstandingBalance,
        periodLabel,
        newInquiries: newInquiriesKpi,
        collections: collectionsKpi,
        groupsAtRisk: opsKpis.groupsAtRisk,
        supplierConfirmationsPending: opsKpis.supplierConfirmationsPending,
        openTaskCount: snapshot.tasks.filter((t) => t.status !== "COMPLETE").length,
        myOpenTaskCount: plan.myTasks && !failed.has("myTasks") ? myTasks.length : null,
        overdueBalance: receivables ? overdueBalance : null,
        refundsPending: refundsPending ? refundsPending.count : null,
        visaQueue: visaQueue ? visaQueue.counts : null,
        quotePipeline: quotePipeline
          ? {
              open: quotePipeline.open,
              expiringSoon: quotePipeline.counts.expiringSoon,
              accepted: quotePipeline.counts.accepted,
              total: quotePipeline.total,
              acceptRatePercent: quotePipeline.acceptRatePercent,
            }
          : null,
        supplierPayables: supplierPayables
          ? { paymentsDueByCurrency: supplierPayables.paymentsDueByCurrency }
          : null,
        documentReview: documentReview
          ? { awaitingReview: documentReview.counts.awaitingReview, missingDocuments: documentReview.counts.missingDocuments }
          : null,
        executive: overview
          ? {
              summary: computeExecutiveSummary(overview.bookingsCurrent, overview.bookingsPrevious, overview.groups),
              showMargin: reportsCan.viewCostAndMargin,
            }
          : null,
      }) },
      DASHBOARD_KPI_CAP,
    ),
    myDay,
    departureGroups: buildDepartureGroups(snapshot.groups, role, text),
    today,
    attention,
    quotePipeline,
    supplierPayables,
    approvals,
    copilotToday,
    businessHealth,
    pipeline,
    visaQueue,
    documentReview,
    seatPace,
    payroll,
    leadAttention,
    collections,
  };
}
