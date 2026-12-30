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
import { buildLeadFunnel, buildLeadSourcePerformance, buildSalesTeamPerformance } from "@/lib/data/reports/reports-sales";
import {
  dashboardPeriodLabel,
  buildStatusLine,
  selectKpis,
  activityTypeFor,
  buildKpiCandidates,
  dashboardWindows,
  formatByCurrency,
  sumByCurrency,
  type PeriodCount,
  toReportPeriod,
  trendGranularityFor,
  type DashboardPeriod,
} from "@/lib/data/dashboard/dashboard";
import { rankAttentionRows } from "@/lib/data/dashboard/dashboard-attention";
import { planDashboardFetch } from "@/lib/data/dashboard/dashboard-fetch-plan";
import {
  DASHBOARD_KPI_CAP,
  resolveDashboardKpiOrder,
  type DashboardPanelId,
} from "@/lib/data/dashboard/dashboard-layout";
import { buildSeatPacePoints } from "@/lib/data/dashboard/dashboard-pace";
import { resolvePeriod } from "@/lib/data/reports/reports-period";
import { DEFAULT_REPORT_FILTERS, type ReportFilters } from "@/app/(main)/reports/types";
import type { OperationsFlightItem, OperationsGroupSummary } from "@/lib/types/operations";
import { buildDocumentReview } from "@/lib/data/dashboard/dashboard-documents";
import { buildCampaignPulse } from "@/lib/data/dashboard/dashboard-campaigns";
import { buildInboxSla } from "@/lib/data/dashboard/dashboard-inbox";
import { loadQueueCounts } from "@/lib/data/inbox/inbox-queue-repository";
import { listCampaignsWithMetrics } from "@/lib/data/marketing/campaigns-repository";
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
import { fetchAllRows } from "@/lib/supabase/fetch-all-rows";
import { createClient } from "@/lib/supabase/server";
import { COLOMBO_TZ, colomboDayBounds, colomboDayKey } from "@/lib/date";

import type {
  ApprovalsSummary,
  AttentionRow,
  BusinessHealthData,
  DashboardData,
  LeadAttentionMetric,
  MyDayData,
  MyDayTask,
  PipelineData,
  UpcomingDepartureGroup,
} from "@/lib/types/dashboard";
import { bucketPipelineValue, type PipelineValueBucket } from "@/lib/inbox/pipeline-value";
import { ownerInboxMetricsFromRow } from "@/lib/inbox/owner-kpis";
import { resolveEntitlements } from "@/lib/billing/entitlements";
import { resolveInboxFeatureAvailability } from "@/lib/inbox/feature-availability";

async function db() {
  return createClient(await cookies());
}

export interface InboxOwnerIntelligence {
  metrics: Array<{ label: string; value: number; queueCode: string }>;
  pipeline: PipelineValueBucket[];
  languageBuckets: Array<{ languageCode: string; conversations: number }>;
}

export async function loadInboxOwnerIntelligence(role: StaffRole, agencyId: string | null): Promise<InboxOwnerIntelligence | null> {
  if (!agencyId || (role !== "ADMIN" && role !== "CEO")) return null;
  const client = await db();
  const availability = resolveInboxFeatureAvailability({ entitlements: await resolveEntitlements(client, agencyId), inboxQueuesV2: false });
  if (availability.ownerPanel === "NONE") return null;
  const [{ data: kpi }, { data: qualifiedMembership }, { data: settings }, { data: languageRows }] = await Promise.all([
    client.from("inbox_owner_kpis").select("*").eq("agency_id", agencyId).maybeSingle(),
    fetchAllRows<{ conversation_id: string }, unknown>((from, to) =>
      client.from("conversation_queue_membership").select("conversation_id").eq("agency_id", agencyId).eq("queue_code", "QUALIFIED").order("conversation_id").range(from, to),
    ),
    client.from("agency_settings").select("default_currency").eq("agency_id", agencyId).maybeSingle(),
    client.from("inbox_language_kpis_daily").select("language_code, conversations").eq("agency_id", agencyId).gte("day", new Date(Date.now() - 30 * 86_400_000).toISOString().slice(0, 10)),
  ]);
  const qualifiedIds = ((qualifiedMembership ?? []) as Array<{ conversation_id: string }>).map((row) => row.conversation_id);
  // In parts: the ids travel in the request address.
  const intelligence: unknown[] = [];
  for (let start = 0; start < qualifiedIds.length; start += 200) {
    const { data } = await client.from("conversation_intelligence").select("matched_offer").eq("agency_id", agencyId).in("conversation_id", qualifiedIds.slice(start, start + 200)).not("matched_offer", "is", null);
    intelligence.push(...(data ?? []));
  }
  const row = (kpi ?? {}) as Record<string, unknown>;
  const metrics = ownerInboxMetricsFromRow(row);
  const offers = (intelligence as Array<{ matched_offer: { currency?: string; totalPrice?: number; pricePerPerson?: number } | null }>).flatMap(({ matched_offer }) => {
    if (!matched_offer?.currency) return [];
    const amount = matched_offer.totalPrice ?? matched_offer.pricePerPerson;
    return amount === undefined ? [] : [{ currency: matched_offer.currency, amountCents: Math.round(amount * 100) }];
  });
  const languageBuckets = new Map<string, number>();
  for (const row of (languageRows ?? []) as Array<{ language_code: string; conversations: number | string }>) languageBuckets.set(row.language_code, (languageBuckets.get(row.language_code) ?? 0) + Number(row.conversations));
  return { metrics, pipeline: bucketPipelineValue(offers, (settings?.default_currency as string | undefined) ?? "LKR"), languageBuckets: [...languageBuckets].map(([languageCode, conversations]) => ({ languageCode, conversations })) };
}

const numberFormatter = new Intl.NumberFormat("en-US");

function formatExact(currency: string, value: number): string {
  return `${currency} ${numberFormatter.format(Math.round(value))}`;
}

const dateFormatter = new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short", timeZone: COLOMBO_TZ });
const dateYearFormatter = new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: COLOMBO_TZ });
const timeFormatter = new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit", timeZone: COLOMBO_TZ });

function timeAgo(iso: string, nowMs: number): string {
  const diffMs = nowMs - new Date(iso).getTime();
  const minutes = Math.floor(diffMs / 60_000);
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hr${hours === 1 ? "" : "s"} ago`;
  const days = Math.floor(hours / 24);
  return `${days} day${days === 1 ? "" : "s"} ago`;
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "—";
  return (parts[0][0] + (parts[1]?.[0] ?? "")).toUpperCase();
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
}): MyDayData {
  const endOfToday = colomboDayBounds(colomboDayKey(new Date(input.nowMs))).end;

  const rows: MyDayTask[] = input.tasks.map((t) => {
    const dueMs = new Date(t.due_at).getTime();
    const overdue = dueMs < input.nowMs;
    const dueLabel = overdue
      ? `Overdue since ${dateFormatter.format(new Date(t.due_at))}`
      : dueMs <= endOfToday.getTime()
        ? `Due ${timeFormatter.format(new Date(t.due_at))}`
        : `Due ${dateFormatter.format(new Date(t.due_at))}`;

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

/* ── Upcoming departures ──────────────────────────────────────────────────── */

function readinessStateFor(group: OperationsGroupSummary): UpcomingDepartureGroup["readinessState"] {
  if (group.groupStatus === "PLANNING" && group.daysUntilDeparture > 60) return "Selling";
  if (group.readinessStatus === "READY") return "Ready";
  if (group.readinessStatus === "BLOCKED") return "At Risk";
  return "Needs Attention";
}

function buildDepartureGroups(groups: OperationsGroupSummary[]): UpcomingDepartureGroup[] {
  return groups
    .filter((g) => g.groupStatus !== "COMPLETED" && g.groupStatus !== "CLOSED" && g.groupStatus !== "CANCELLED")
    .sort((a, b) => a.daysUntilDeparture - b.daysUntilDeparture)
    .slice(0, 3)
    .map((g) => {
      const documentsComplete = Math.max(g.pilgrimCount - g.documentsMissingCount, 0);
      const visasComplete = Math.max(g.pilgrimCount - g.visaPendingCount, 0);
      const paymentsComplete = Math.max(g.pilgrimCount - (g.paymentsOverdueCount ?? 0), 0);
      const departureLabel = g.departureDate ? dateFormatter.format(new Date(g.departureDate)) : "";
      const returnLabel = g.returnDate ? dateYearFormatter.format(new Date(g.returnDate)) : "";

      return {
        id: g.id,
        category: g.journeyType === "UMRAH" ? "Umrah" : "Hajj",
        name: g.groupName,
        code: g.groupCode,
        countdownDays: g.daysUntilDeparture,
        countdownLabel: g.salesStatus === "SELLING" && g.groupStatus === "PLANNING" ? "Selling" : `Departs in ${g.daysUntilDeparture} days`,
        routeAndDates: `${g.branch} · ${departureLabel}–${returnLabel}`,
        pilgrimCount: g.pilgrimCount,
        totalCapacity: g.capacity,
        guideName: g.primaryGuideName ?? "Unassigned",
        guideArabic: "مشرف المجموعة",
        readiness: {
          documents: { completed: documentsComplete, total: g.pilgrimCount },
          visas: { completed: visasComplete, total: g.pilgrimCount },
          payments: { completed: paymentsComplete, total: g.pilgrimCount },
          operationsStatus: g.blockers[0]?.message ?? "On track",
        },
        progressPercentage: g.readinessScore,
        readinessState: readinessStateFor(g),
        riskReason: g.blockers[0]?.message ?? "All core requirements on track",
        destination: `/departure-groups/${g.id}`,
      };
    });
}

/* ── Attention Rail ───────────────────────────────────────────────────────── */

function minDays(groups: { daysUntilDeparture: number }[]): number | null {
  return groups.length === 0 ? null : Math.min(...groups.map((g) => g.daysUntilDeparture));
}

/**
 * Candidate rows for the Attention Rail (§5.4) — every count here comes
 * straight from data already loaded for this render (the Operations
 * snapshot, the lead-attention items, the refunds summary). Nothing is
 * queried again. `rankAttentionRows()` (pure, in `dashboard-attention.ts`)
 * does the ordering; this function only builds the pool it ranks from.
 */
function buildAttentionCandidates(input: {
  activeGroups: OperationsGroupSummary[];
  flights: OperationsFlightItem[];
  supplierConfirmationsPending: number;
  minSupplierDays: number | null;
  leadItems: LeadAttentionMetric[];
  refundsPendingCount: number | null;
}): AttentionRow[] {
  const rows: AttentionRow[] = [];

  const withDocsMissing = input.activeGroups.filter((g) => g.documentsMissingCount > 0);
  const documentsMissing = withDocsMissing.reduce((sum, g) => sum + g.documentsMissingCount, 0);
  rows.push({
    id: "docs-missing",
    title: `Chase ${documentsMissing} missing document${documentsMissing === 1 ? "" : "s"}`,
    count: documentsMissing,
    severity: "warning",
    destination: "/documents",
    minDaysUntilDeparture: minDays(withDocsMissing),
  });

  const withVisaPending = input.activeGroups.filter((g) => g.visaPendingCount > 0);
  const visaPending = withVisaPending.reduce((sum, g) => sum + g.visaPendingCount, 0);
  rows.push({
    id: "visa-pending",
    title: `Submit ${visaPending} pending visa application${visaPending === 1 ? "" : "s"}`,
    count: visaPending,
    severity: "critical",
    destination: "/visa",
    minDaysUntilDeparture: minDays(withVisaPending),
  });

  const withPaymentsOverdue = input.activeGroups.filter((g) => (g.paymentsOverdueCount ?? 0) > 0);
  const paymentsOverdue = withPaymentsOverdue.reduce((sum, g) => sum + (g.paymentsOverdueCount ?? 0), 0);
  rows.push({
    id: "payments-overdue",
    title: `Collect from ${paymentsOverdue} overdue pilgrim${paymentsOverdue === 1 ? "" : "s"}`,
    count: paymentsOverdue,
    severity: "warning",
    destination: "/finance?view=receivables&subview=balances",
    minDaysUntilDeparture: minDays(withPaymentsOverdue),
  });

  const overdueFlights = input.flights.filter((f) => f.riskState === "OVERDUE");
  rows.push({
    id: "flights-overdue",
    title: `Ticket ${overdueFlights.length} flight${overdueFlights.length === 1 ? "" : "s"} past deadline`,
    count: overdueFlights.length,
    severity: "critical",
    destination: "/operations",
    minDaysUntilDeparture: minDays(overdueFlights),
  });

  const mismatchFlights = input.flights.filter((f) => f.nameMismatchCount > 0);
  const nameMismatches = mismatchFlights.reduce((sum, f) => sum + f.nameMismatchCount, 0);
  rows.push({
    id: "name-mismatches",
    title: `Fix ${nameMismatches} passenger name mismatch${nameMismatches === 1 ? "" : "es"}`,
    count: nameMismatches,
    severity: "warning",
    destination: "/operations",
    minDaysUntilDeparture: minDays(mismatchFlights),
  });

  rows.push({
    id: "suppliers-pending",
    title: `Confirm ${input.supplierConfirmationsPending} supplier booking${input.supplierConfirmationsPending === 1 ? "" : "s"}`,
    count: input.supplierConfirmationsPending,
    severity: "warning",
    destination: "/operations",
    minDaysUntilDeparture: input.minSupplierDays,
  });

  const withRoomingIncomplete = input.activeGroups.filter((g) => g.pilgrimCount > 0 && g.roomingAssignedCount < g.pilgrimCount);
  const roomingIncomplete = withRoomingIncomplete.reduce((sum, g) => sum + (g.pilgrimCount - g.roomingAssignedCount), 0);
  rows.push({
    id: "rooming-incomplete",
    title: `Assign rooming for ${roomingIncomplete} pilgrim${roomingIncomplete === 1 ? "" : "s"}`,
    count: roomingIncomplete,
    severity: "info",
    destination: "/departure-groups",
    minDaysUntilDeparture: minDays(withRoomingIncomplete),
  });

  const unassignedLeads = input.leadItems.find((i) => i.id === "lat-unassigned");
  if (unassignedLeads) {
    rows.push({
      id: "leads-unassigned",
      title: `Assign ${unassignedLeads.count} unassigned inquir${unassignedLeads.count === 1 ? "y" : "ies"}`,
      count: unassignedLeads.count,
      severity: "critical",
      destination: unassignedLeads.destination,
      minDaysUntilDeparture: null,
    });
  }

  const staleLeads = input.leadItems.find((i) => i.id === "lat-not-contacted");
  if (staleLeads) {
    rows.push({
      id: "leads-not-contacted",
      title: `Call ${staleLeads.count} lead${staleLeads.count === 1 ? "" : "s"} not contacted in 24h`,
      count: staleLeads.count,
      severity: "warning",
      destination: staleLeads.destination,
      minDaysUntilDeparture: null,
    });
  }

  if (input.refundsPendingCount !== null) {
    rows.push({
      id: "refunds-pending",
      title: `Approve ${input.refundsPendingCount} pending refund${input.refundsPendingCount === 1 ? "" : "s"}`,
      count: input.refundsPendingCount,
      severity: "info",
      destination: "/finance?view=receivables&subview=adjustments",
      minDaysUntilDeparture: null,
    });
  }

  return rows;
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
  | "campaigns"
  | "inboxQueues";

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
): Promise<DashboardData> {
  const supabase = await db();
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const monthStart = new Date(dashboardWindows("THIS_MONTH", new Date(nowMs)).current.fromIso);

  // Drives L1 KPI deltas and L3 trend charts (§6) — L2 panels stay pinned
  // to "this calendar month" / "live", never the selector.
  // The revenue trend keeps Reports' own window: its facts are loaded and bucketed by Reports.
  const resolvedPeriod = resolvePeriod(toReportPeriod(period), null, null, nowIso);
  const { current: kpiWindow, previous: comparisonWindow } = dashboardWindows(period, new Date(nowMs));
  const periodLabel = dashboardPeriodLabel(period);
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

  const [snapshot, leadFacts, receivables, payments, refundsPending, myTasksRead, openProposals, copilotToday, financeReport, salesReport, overview, visaQueue, documentReview, supplierPayables, quotePipeline, campaignPulse, inboxSla] =
    await Promise.all([
      buildOperationsSnapshot(supabase, role, assignedGroupIds),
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
      read("financeReport", plan.financeReport, () => loadReportsFinanceSnapshot(supabase, reportFilters, nowIso, reportsCan)),
      // Pipeline (§5.9) and Team Performance (§5.10) share one fact set.
      read("salesReport", plan.salesReport, () => loadReportsSalesSnapshot(supabase, reportFilters, nowIso)),
      // Revenue / Gross Margin tiles - Reports' own executive summary, never a re-derivation.
      read("overview", plan.overview, () => loadReportsOverviewSnapshot(supabase, reportFilters, nowIso, reportsCan)),
      // Visa queue - the visa module's own rows and derivations, trimmed to group-level counts.
      read("visaQueue", plan.visaQueue, async () => buildVisaQueue(toVisaListItems(await loadVisaQueue(supabase), nowIso))),
      // Document review - the Documents module's own rows and derivations, trimmed to group-level counts.
      read("documentQueue", plan.documents, async () =>
        buildDocumentReview(toDocumentListItems(await loadDocumentQueue(supabase), nowIso)),
      ),
      // Supplier payables - the directory view, with the person's own capabilities
      // so the loader itself strips amounts they may not see.
      read("supplierDirectory", plan.suppliers, async () =>
        buildSupplierPayables(toSupplierListItems(await loadSupplierDirectory(supabase, caps.suppliers)), nowIso),
      ),
      // Quotes pending - a column-limited read of lead_quotes, counted with the Quotes page's own rules.
      read("quotes", plan.quotes, async () => buildQuotePipeline(await loadQuoteDashboardFacts(supabase), nowIso)),
      // Campaign pulse - the Campaigns module's own per-campaign metrics (its heaviest read; budgeted in T17).
      read("campaigns", plan.campaigns, async () => buildCampaignPulse(await listCampaignsWithMetrics(supabase), nowIso)),
      // Inbox - the rail's own queue counts (one RPC), with the plan's SLA entitlement
      // deciding whether the two SLA figures exist at all.
      read("inboxQueues", plan.inboxSla, async () => {
        const [counts, entitlements] = await Promise.all([
          loadQueueCounts(supabase, staffId),
          agencyId ? resolveEntitlements(supabase, agencyId) : Promise.resolve(null),
        ]);
        const availability = resolveInboxFeatureAvailability({ entitlements, inboxQueuesV2: false });
        return buildInboxSla(counts, availability.sla);
      }),
    ]);

  const myTasks = myTasksRead ?? [];

  const leads = leadFacts ?? [];

  const receivableRows = receivables ?? [];
  const outstandingBalance = sumByCurrency(receivableRows, (r) => r.currency, (r) => r.outstanding_balance);
  // `overdue_amount` is the unpaid part of milestones past due (Finance's own definition), not the whole balance.
  const overdueBalance = sumByCurrency(receivableRows, (r) => r.currency, (r) => Number(r.overdue_amount));
  const overdueTotal = Object.values(overdueBalance).reduce((sum, amount) => sum + amount, 0);
  const collectedThisMonth = sumByCurrency(
    payments?.filter((p) => p.status === "COMPLETED" && new Date(p.paid_at).getTime() >= monthStart.getTime()) ?? [],
    (p) => p.currency,
    (p) => p.amount,
  );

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
        thisMonth: formatByCurrency(collectedThisMonth),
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
          .sort((a, b) => (a.next_due_at ?? "9999").localeCompare(b.next_due_at ?? "9999"))
          .slice(0, 6)
          .map((r) => {
            const overdue = r.overdue_milestone_count > 0;
            return {
              id: r.booking_id,
              pilgrimName: r.primary_contact_name,
              groupName: r.group_name,
              amount: formatExact(r.currency, r.outstanding_balance),
              statusLabel: overdue ? "Overdue" : r.next_due_at ? `Due ${dateFormatter.format(new Date(r.next_due_at))}` : "No due date set",
              dueDate: r.next_due_at ? dateFormatter.format(new Date(r.next_due_at)) : "—",
              severity: (overdue ? "critical" : "warning") as "critical" | "warning",
              phone: r.primary_contact_phone,
            };
          }),
      }
    : null;

  // The group activity log, already scoped by `buildOperationsSnapshot` (a
  // GUIDE sees only their assigned groups). Not `loadMergedActivityFeed`:
  // that is one person's own log plus their account-security events, which
  // would show an admin only their own actions on the landing page.
  //
  // Payment lines can carry amounts, and every role other than GUIDE reads
  // every group's log, so they are shown only to a role that may see the
  // ledger. Filtered *before* the cap so the feed still fills.
  const activity = snapshot.activity
    .filter((a) => a.entityType !== "PAYMENT" || financeCan.viewLedger)
    .slice(0, 8)
    .map((a) => ({
      id: a.id,
      actor: a.isSystem ? "System" : a.actorName,
      action: a.message,
      target: a.groupName,
      timeAgo: timeAgo(a.createdAt, nowMs),
      avatarInitials: a.isSystem ? "SY" : initials(a.actorName),
      type: activityTypeFor(a.entityType),
      destination: `/departure-groups/${a.groupId}`,
    }));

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
      ["leads", "receivables", "payments", "refunds", "myTasks", "overview", "visaQueue", "documentQueue", "supplierDirectory", "quotes"] as const
    ).some((name) => failed.has(name)),
  });

  const leadAttention = leadFacts ? buildLeadAttention(leads, nowMs) : { items: [] as LeadAttentionMetric[] };

  const groupDaysById = new Map(snapshot.groups.map((g) => [g.id, g.daysUntilDeparture]));
  const myDay = buildMyDay({
    tasks: myTasks,
    groupDaysById,
    nowMs,
    unassignedCount: role === "ADMIN" || role === "CEO" ? opsKpis.unassignedWork : null,
  });

  const pendingSupplierRows = snapshot.supplierRows.filter((r) => r.status === "NOT_REQUESTED" || r.status === "REQUESTED");
  const attentionRail = rankAttentionRows(
    buildAttentionCandidates({
      activeGroups: activeGroupsForStatus,
      flights: snapshot.flights,
      supplierConfirmationsPending: opsKpis.supplierConfirmationsPending,
      minSupplierDays: minDays(pendingSupplierRows),
      leadItems: leadAttention.items,
      refundsPendingCount: refundsPending ? refundsPending.count : null,
    }),
  );

  const approvals: ApprovalsSummary | null = openProposals
    ? { totalCount: openProposals.length, top: openProposals.slice(0, 3) }
    : null;

  const businessHealth: BusinessHealthData | null = financeReport
    ? {
        revenueTrend: buildRevenueTrend(
          financeReport.bookings,
          financeReport.payments,
          resolvedPeriod.fromIso,
          resolvedPeriod.toIso,
          trendGranularityFor(period),
        ),
        fromIso: resolvedPeriod.fromIso,
        toIso: resolvedPeriod.toIso,
        collections: buildCollectionsSummary(financeReport.bookings, financeReport.payments, financeReport.groups),
        receivablesAging: buildReceivablesAging(financeReport.milestones, nowIso),
        margin: reportsCan.viewCostAndMargin ? buildPackageProfitability(financeReport.groups) : null,
      }
    : null;

  const pipeline: PipelineData | null = salesReport
    ? {
        funnel: buildLeadFunnel(salesReport.leads),
        topSources: buildLeadSourcePerformance(salesReport.leads).slice(0, 3),
      }
    : null;

  // Team Performance (§5.10) — ADMIN, CEO, MARKETING only, matching the
  // plan's role table; every other role already sees its own work in My Day.
  const teamPerformance =
    salesReport && (role === "ADMIN" || role === "CEO" || role === "MARKETING")
      ? buildSalesTeamPerformance(salesReport.leads).slice(0, 6)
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
  markFailed("approvals", "proposals");
  markFailed("revenue-trend", "financeReport");
  markFailed("pipeline", "salesReport");
  markFailed("team-performance", "salesReport");
  markFailed("my-day", "myTasks");
  markFailed("visa-queue", "visaQueue");
  markFailed("document-review", "documentQueue");
  markFailed("supplier-payables", "supplierDirectory");
  markFailed("quotes-pending", "quotes");
  markFailed("campaign-pulse", "campaigns");
  markFailed("inbox-sla", "inboxQueues");

  return {
    statusLine,
    blockErrors,
    kpis: selectKpis(
      resolveDashboardKpiOrder(role),
      buildKpiCandidates({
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
      }),
      DASHBOARD_KPI_CAP,
    ),
    myDay,
    departureGroups: buildDepartureGroups(snapshot.groups),
    attentionRail,
    approvals,
    copilotToday,
    businessHealth,
    pipeline,
    visaQueue,
    documentReview,
    supplierPayables,
    quotePipeline,
    campaignPulse,
    inboxSla,
    teamPerformance,
    seatPace,
    leadAttention,
    collections,
    recentActivities: activity,
  };
}
