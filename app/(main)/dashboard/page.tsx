import { getLocale, getTranslations } from "next-intl/server";
import type { DashboardText } from "@/lib/data/dashboard/dashboard-text";
import type { ReactNode } from "react";

import PageHeader from "@/components/shared/page-header";
import { Card } from "@/components/ui/card";
import { getCurrentStaffRole } from "@/lib/data/departure-groups/departure-groups";
import { getCurrentDashboardCapabilities } from "@/lib/data/dashboard/dashboard-capabilities";
import { loadDashboardData } from "@/lib/data/dashboard/dashboard-repository";
import { resolveDashboardPeriod } from "@/lib/data/dashboard/dashboard";
import {
  resolveDashboardLayout,
  type DashboardPanelId,
} from "@/lib/data/dashboard/dashboard-layout";
import { guideEarnings, monthlyPayCost } from "@/lib/data/payroll/payroll";
import { visibleBlocks } from "@/lib/access/dashboard-access";
import type { StaffRole } from "@/lib/access/departure-groups-access";
import { withTiming } from "@/lib/timing";
import type { DashboardData } from "@/lib/types/dashboard";

import AgentApprovals from "./components/agent-approvals";
import AttentionRail from "./components/attention-rail";
import BlockBoundary, { BlockErrorCard } from "./components/block-boundary";
import Collections from "./components/collections";
import DocumentReview from "./components/document-review";
import Earnings from "./components/earnings";
import PayrollCost from "./components/payroll-cost";
import RecentPayRuns from "./components/recent-pay-runs";
import DashboardMetrics from "./components/metrics";
import MyDay from "./components/my-day";
import PeriodSelector from "./components/period-selector";
import PipelineChart from "./components/pipeline-chart";
import ReceivablesAge from "./components/receivables-age";
import QuotesExpiring from "./components/quotes-expiring";
import RevenueCard from "./components/revenue-card";
import SeatList from "./components/seat-list";
import SetupGuideCard from "./components/setup-guide-card";
import SupplierPayables from "./components/supplier-payables";
import TodayStrip from "./components/today-strip";
import UpcomingDepartures from "./components/upcoming-departures";
import VisaQueue from "./components/visa-queue";

/**
 * Dashboard — the landing route (`/` redirects here). A Server Component so
 * every figure is measured against one clock and fetched once per render.
 * `lib/data/dashboard/dashboard-layout.ts` says which blocks a role's page
 * prefers and in what order; `lib/access/dashboard-access.ts` says which of
 * those the signed-in person may see.
 */
export const dynamic = "force-dynamic";

/**
 * How much of a row each block asks for. Rows wrap and stretch to fill, so a
 * role (or custom role) with fewer blocks never leaves a hole in the page.
 */
const WIDE = "flex-[8_1_34rem]";
const HALF = "flex-[6_1_26rem]";
const NARROW = "flex-[4_1_19rem]";

/** The tiles whose figure follows the date selector. */
const PERIOD_KPIS: ReadonlySet<string> = new Set(["revenue", "collections-period", "new-inquiries"]);

/** A `Record` over every block id, so a new block cannot ship without a name and a width. */
const BLOCKS: Record<DashboardPanelId, { label: string; width: string }> = {
  kpis: { label: "Key figures", width: "basis-full" },
  "revenue-trend": { label: "Booked and collected", width: "basis-full" },
  "attention-rail": { label: "Needs attention", width: "flex-[8_1_46rem]" },
  "upcoming-departures": { label: "Next departures", width: WIDE },
  "seat-fill-pace": { label: "Seats to sell", width: HALF },
  // Its table needs the room: too wide to share a row with another main queue.
  collections: { label: "Payments to follow up", width: "flex-[8_1_46rem]" },
  pipeline: { label: "Sales pipeline", width: NARROW },
  "visa-queue": { label: "Visa queue", width: HALF },
  "document-review": { label: "Document review", width: HALF },
  "my-day": { label: "My tasks", width: NARROW },
  approvals: { label: "Copilot approvals", width: HALF },
  "quotes-expiring": { label: "Quotes expiring soon", width: HALF },
  "supplier-payables": { label: "Supplier payables", width: HALF },
  "payroll-cost": { label: "Pay by month", width: HALF },
  "pay-runs": { label: "Pay runs", width: WIDE },
  earnings: { label: "Earnings", width: "basis-full" },
};

function renderBlock(id: DashboardPanelId, data: DashboardData, role: StaffRole): ReactNode {
  switch (id) {
    case "kpis":
      return <DashboardMetrics kpis={data.kpis} trend={data.businessHealth?.revenueTrend} />;
    case "revenue-trend":
      // The trend takes two thirds, the ring the rest.
      return (
        data.businessHealth && (
          <div className="grid h-full gap-5 lg:grid-cols-3">
            <div className="min-w-0 lg:col-span-2">
              <RevenueCard data={data.businessHealth} />
            </div>
            <ReceivablesAge aging={data.businessHealth.receivablesAging} />
          </div>
        )
      );
    case "attention-rail":
      return <AttentionRail rows={data.attention} />;
    case "upcoming-departures":
      return <UpcomingDepartures groups={data.departureGroups} />;
    case "seat-fill-pace":
      return <SeatList points={data.seatPace} />;
    case "collections":
      return data.collections && <Collections collections={data.collections} />;
    case "pipeline":
      return data.pipeline && <PipelineChart data={data.pipeline} />;
    case "visa-queue":
      return data.visaQueue && <VisaQueue data={data.visaQueue} />;
    case "document-review":
      return data.documentReview && <DocumentReview data={data.documentReview} />;
    case "my-day":
      return (
        <div id="my-tasks" className="h-full scroll-mt-20">
          <MyDay data={data.myDay} />
        </div>
      );
    case "approvals":
      // Space only when there is a decision to make.
      return (
        data.approvals &&
        data.approvals.totalCount > 0 && (
          <AgentApprovals totalCount={data.approvals.totalCount} top={data.approvals.top} role={role} daily={data.copilotToday} />
        )
      );
    case "quotes-expiring":
      return data.quotePipeline && <QuotesExpiring data={data.quotePipeline} />;
    case "supplier-payables":
      return data.supplierPayables && <SupplierPayables data={data.supplierPayables} />;
    case "payroll-cost":
      return data.payroll && <PayrollCost points={monthlyPayCost(data.payroll.runs, data.payroll.currency)} currency={data.payroll.currency} />;
    case "pay-runs":
      return data.payroll && <RecentPayRuns runs={data.payroll.runs.slice(0, 6)} />;
    case "earnings": {
      const { payroll } = data;
      // A guide's payroll read holds only their own rows.
      const own = payroll?.staff[0];
      return (
        payroll &&
        own && (
          <Earnings
            currency={payroll.currency}
            data={guideEarnings({
              staffId: own.staffId,
              runs: payroll.runs,
              fees: payroll.fees,
              monthlySalary: own.monthlySalary,
              currency: payroll.currency,
              nowIso: new Date().toISOString(),
            })}
          />
        )
      );
    }
  }
}

/** Rows wrap and stretch, so a role with fewer blocks never leaves a hole. */
function BlockRow({ ids, data, role }: { ids: DashboardPanelId[]; data: DashboardData; role: StaffRole }) {
  return (
    <div className="flex flex-wrap items-stretch gap-5">
      {ids.map((id) => {
        const { label, width } = BLOCKS[id];
        const body = data.blockErrors[id] ? <BlockErrorCard label={label} /> : renderBlock(id, data, role);
        if (!body) return null;
        return (
          <div key={id} className={`min-w-0 ${width}`} data-dashboard-block={id}>
            <BlockBoundary label={label}>{body}</BlockBoundary>
          </div>
        );
      })}
    </div>
  );
}

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { role, staffId, agencyId } = await getCurrentStaffRole();
  const [locale, t, tNav, tData, tLabels] = await Promise.all([
    getLocale(),
    getTranslations("dashboard"),
    getTranslations("nav"),
    getTranslations("dashboardData"),
    getTranslations("labels"),
  ]);
  const text: DashboardText = { locale, t: tData as DashboardText["t"] };
  const period = resolveDashboardPeriod((await searchParams).period);

  // Base role + custom-role overrides; decides what is fetched, not just shown.
  const caps = await getCurrentDashboardCapabilities();
  const blocks = visibleBlocks(resolveDashboardLayout(role), caps);

  // Nothing to render: say so, and read nothing.
  const data =
    blocks.length === 0
      ? null
      : await withTiming("dashboard.loadData", () => loadDashboardData(role, staffId, agencyId, period, caps, blocks, text));

  // The overdue tile already states the amount; the strip need not repeat it.
  const today = data?.today.filter((item) => item.id !== "overdue" || !data.kpis.some((kpi) => kpi.id === "overdue-balance")) ?? [];

  return (
    <div className="flex flex-col gap-6 w-full max-w-[1600px] mx-auto pb-10">
      <PageHeader
        title={t("title")}
        breadcrumb={[
          { title: tNav("Home"), link: "/dashboard" },
          { title: t("title"), link: "/dashboard" },
        ]}
        // Only where something on the page follows it.
        action={
          data && (blocks.includes("pipeline") || data.kpis.some((kpi) => PERIOD_KPIS.has(kpi.id))) ? (
            <PeriodSelector period={period} />
          ) : null
        }
      />

      {data ? (
        <>
          <TodayStrip
            items={today}
            note={
              data.statusLine.message.includes(tData("figuresUnavailable"))
                ? tData("figuresUnavailable")
                : data.today.length === 0
                  ? t("nothingWaiting")
                  : null
            }
          />
          <SetupGuideCard />
          <BlockRow ids={blocks} data={data} role={role} />
        </>
      ) : (
        <Card className="p-6 text-sm text-muted-foreground" role="status">
          {t("empty", { role: tLabels.has(role) ? tLabels(role) : role })}
        </Card>
      )}
    </div>
  );
}
