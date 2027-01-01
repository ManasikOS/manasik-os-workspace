"use client";

import {
  ArrowUp,
  ArrowDown,
  MessageSquarePlus,
  ContactRound,
  PlaneTakeoff,
  Wallet,
  HandCoins,
  ClipboardCheck,
  TriangleAlert,
  ListChecks,
  Clock,
  Undo2,
  TrendingUp,
  Percent,
  Truck,
  Users,
  Armchair,
  Stamp,
  FileCheck,
  Banknote,
  FileSignature,
  type LucideIcon,
} from "lucide-react";
import { AdminKpi } from "@/lib/types/dashboard";
import type { RevenueTrendPoint } from "@/lib/data/reports/reports";
import Sparkline from "./sparkline";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { TONE_CLASS, TONE_TEXT, type Tone } from "@/lib/ui/tone";
import { KpiCard, KpiRow } from "@/components/data-table/kpi-card";
import { UI_ICON } from "@/design-tokens";

interface DashboardMetricsProps {
  kpis: AdminKpi[];
  /** The last 12 months, for the two money tiles; absent when the finance report was not read. */
  trend?: RevenueTrendPoint[];
}

/** Each KPI's category icon and tone: what kind of number this is, not how it is doing. */
const KPI_PRESENTATION: Record<string, { icon: LucideIcon; tone: Tone }> = {
  "new-inquiries": { icon: MessageSquarePlus, tone: "info" },
  "active-pilgrims": { icon: ContactRound, tone: "brand" },
  "departing-30": { icon: PlaneTakeoff, tone: "info" },
  "collections-period": { icon: Wallet, tone: "success" },
  "outstanding-balance": { icon: HandCoins, tone: "warning" },
  "group-readiness": { icon: ClipboardCheck, tone: "success" },
  revenue: { icon: TrendingUp, tone: "success" },
  "gross-margin": { icon: Percent, tone: "brand" },
  "overdue-balance": { icon: Clock, tone: "danger" },
  "refunds-pending": { icon: Undo2, tone: "warning" },
  "groups-at-risk": { icon: TriangleAlert, tone: "danger" },
  "open-tasks": { icon: ListChecks, tone: "info" },
  "my-open-tasks": { icon: ListChecks, tone: "brand" },
  "supplier-confirmations-pending": { icon: Truck, tone: "warning" },
  "my-groups": { icon: Users, tone: "brand" },
  "avg-seat-fill": { icon: Armchair, tone: "info" },
  "visa-pending": { icon: Stamp, tone: "info" },
  "docs-awaiting-review": { icon: FileCheck, tone: "info" },
  "supplier-payments-due": { icon: Banknote, tone: "warning" },
  "open-quotes": { icon: FileSignature, tone: "info" },
  "quote-booking-rate": { icon: Percent, tone: "success" },
  "pay-awaiting": { icon: Clock, tone: "warning" },
  "pay-paid-year": { icon: Wallet, tone: "success" },
  "salary-bill": { icon: Banknote, tone: "info" },
  "unpriced-trips": { icon: TriangleAlert, tone: "warning" },
};

/** The headline figures, on the same KPI tiles every list page uses. */
export default function DashboardMetrics({ kpis, trend = [] }: DashboardMetricsProps) {
  const series: Record<string, number[]> = {
    revenue: trend.map((point) => point.bookedValue),
    "collections-period": trend.map((point) => point.cashCollected),
  };
  return (
    <KpiRow columns={kpis.length >= 4 ? 4 : kpis.length === 2 ? 2 : 3}>
      {kpis.map((kpi) => {
        const { icon: Icon, tone } = KPI_PRESENTATION[kpi.id] ?? { icon: ClipboardCheck, tone: "neutral" as Tone };
        const trendTone: Tone = kpi.trendType === "positive" ? "success" : kpi.trendType === "negative" ? "danger" : "neutral";
        return (
          <Link key={kpi.id} href={kpi.destination} className="block rounded-md focus-visible:outline-2 focus-visible:outline-ring">
            <KpiCard
              title={kpi.title}
              icon={<Icon className={cn(UI_ICON.md, TONE_TEXT[tone])} />}
              value={kpi.value}
              desc={
                <>
                  {kpi.trend ? (
                    <span className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5", TONE_CLASS[trendTone])}>
                      {kpi.trendType === "positive" && <ArrowUp className={UI_ICON.xs} />}
                      {kpi.trendType === "negative" && <ArrowDown className={UI_ICON.xs} />}
                      {kpi.trend}
                    </span>
                  ) : (
                    kpi.supportingText
                  )}
                  {series[kpi.id] && <Sparkline values={series[kpi.id]} />}
                </>
              }
            />
          </Link>
        );
      })}
    </KpiRow>
  );
}
