"use client";

import { useTranslations } from "next-intl";
import { useDirection } from "@base-ui/react/direction-provider";
import { Area, AreaChart, CartesianGrid, XAxis, YAxis } from "recharts";

import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import type { BusinessHealthData } from "@/lib/types/dashboard";

import { UI_TEXT } from "@/design-tokens";

import DashboardCard from "./dashboard-card";

const SERIES = ["bookedValue", "cashCollected"] as const;

const compact = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 });

/** Booked value against cash collected. A chart only once there are points to form a trend. */
export default function RevenueCard({ data }: { data: BusinessHealthData }) {
  const t = useTranslations("dashboard.revenue");
  const rtl = useDirection() === "rtl";
  const trendConfig = {
    bookedValue: { label: t("booked"), color: "var(--primary)" },
    cashCollected: { label: t("cash"), color: "var(--accent)" },
  } satisfies ChartConfig;
  const points = data.revenueTrend.filter((point) => point.bookedValue > 0 || point.cashCollected > 0);

  return (
    <DashboardCard title={t("title")} description={t("last12")} href="/reports" hrefLabel={t("open")}>
      {points.length === 0 ? (
        <p className={UI_TEXT.bodyMuted}>{t("none")}</p>
      ) : points.length === 1 ? (
        <p className={UI_TEXT.body}>
          {t("single", { month: points[0].bucketLabel, booked: compact.format(points[0].bookedValue), collected: compact.format(points[0].cashCollected) })}
        </p>
      ) : (
        <ChartContainer dir="ltr" config={trendConfig} className="aspect-auto h-64 w-full">
          <AreaChart accessibilityLayer data={data.revenueTrend} margin={{ left: 12, right: 12 }}>
            <defs>
              {SERIES.map((key) => (
                <linearGradient key={key} id={`fill-${key}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor={`var(--color-${key})`} stopOpacity={0.8} />
                  <stop offset="95%" stopColor={`var(--color-${key})`} stopOpacity={0.1} />
                </linearGradient>
              ))}
            </defs>
            <CartesianGrid vertical={false} />
            <XAxis reversed={rtl} dataKey="bucketLabel" tickLine={false} axisLine={false} tickMargin={8} minTickGap={32} />
            <YAxis orientation={rtl ? "right" : "left"} width={40} tickLine={false} axisLine={false} tickMargin={8} tickFormatter={(value) => compact.format(Number(value))} />
            <ChartTooltip cursor={false} content={<ChartTooltipContent indicator="dot" />} />
            {SERIES.map((key) => (
              <Area key={key} dataKey={key} type="monotone" fill={`url(#fill-${key})`} fillOpacity={0.4} stroke={`var(--color-${key})`} />
            ))}
            <ChartLegend content={<ChartLegendContent />} />
          </AreaChart>
        </ChartContainer>
      )}
    </DashboardCard>
  );
}
