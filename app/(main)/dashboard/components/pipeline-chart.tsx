"use client";

import { useTranslations } from "next-intl";
import { useDirection } from "@base-ui/react/direction-provider";
import { useDataLabel } from "@/lib/i18n/use-data-label";
import { Bar, BarChart, LabelList, XAxis, YAxis } from "recharts";

import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import { EmptyState } from "@/components/ui/tone-badge";
import type { PipelineData } from "@/lib/types/dashboard";

import { UI_STACK, UI_TEXT } from "@/design-tokens";
import { cn } from "@/lib/utils";
import DashboardCard from "./dashboard-card";

/** Where inquiries are in the funnel, and which sources bring them. */
export default function PipelineChart({ data }: { data: PipelineData }) {
  const t = useTranslations("dashboard.pipeline");
  const dataLabel = useDataLabel();
  const rtl = useDirection() === "rtl";
  const config = { count: { label: t("leads"), color: "var(--primary)" } } satisfies ChartConfig;
  const funnel = data.funnel.map((row) => ({ ...row, label: dataLabel(row.label) }));
  const empty = data.funnel.every((row) => row.count === 0);

  return (
    <DashboardCard title={t("title")} description={t("description")} href="/leads">
      {empty ? (
        <EmptyState title={t("none")} description={t("noneDescription")} />
      ) : (
        <ChartContainer dir="ltr" config={config} className="aspect-auto w-full" style={{ height: data.funnel.length * 40 }}>
          <BarChart accessibilityLayer data={funnel} layout="vertical" margin={rtl ? { left: 32 } : { right: 32 }}>
            <XAxis reversed={rtl} type="number" hide />
            <YAxis orientation={rtl ? "right" : "left"} type="category" dataKey="label" width={104} tickLine={false} axisLine={false} />
            <ChartTooltip cursor={false} content={<ChartTooltipContent hideLabel />} />
            <Bar dataKey="count" fill="var(--color-count)" radius={5} barSize={20}>
              <LabelList position={rtl ? "left" : "right"} offset={8} className="fill-foreground" fontSize={12} />
            </Bar>
          </BarChart>
        </ChartContainer>
      )}

      {data.topSources.length > 0 && (
        <div className={cn(UI_STACK.xs, "border-t border-border/40 pt-3")}>
          <p className={UI_TEXT.labelMuted}>{t("topSources")}</p>
          <ul className={UI_STACK.xs}>
            {data.topSources.map((source) => (
              <li key={source.source} className="flex justify-between gap-2">
                <span className={cn(UI_TEXT.label, "truncate")}>{dataLabel(source.label)}</span>
                <span className={cn(UI_TEXT.numberMuted, "shrink-0")}>
                  {t("source", { count: source.leadCount, percent: Math.round(source.conversionPercent) })}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </DashboardCard>
  );
}
