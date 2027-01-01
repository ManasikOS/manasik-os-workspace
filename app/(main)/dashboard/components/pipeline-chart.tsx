"use client";

import { Bar, BarChart, LabelList, XAxis, YAxis } from "recharts";

import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import { EmptyState } from "@/components/ui/tone-badge";
import type { PipelineData } from "@/lib/types/dashboard";

import { UI_STACK, UI_TEXT } from "@/design-tokens";
import { cn } from "@/lib/utils";
import DashboardCard from "./dashboard-card";

const config = { count: { label: "Leads", color: "var(--primary)" } } satisfies ChartConfig;

/** Where inquiries are in the funnel, and which sources bring them. */
export default function PipelineChart({ data }: { data: PipelineData }) {
  const empty = data.funnel.every((row) => row.count === 0);

  return (
    <DashboardCard title="Sales pipeline" description="Inquiries by stage" href="/leads">
      {empty ? (
        <EmptyState title="No inquiries yet" description="Stages fill as leads arrive." />
      ) : (
        <ChartContainer config={config} className="aspect-auto w-full" style={{ height: data.funnel.length * 40 }}>
          <BarChart accessibilityLayer data={data.funnel} layout="vertical" margin={{ right: 32 }}>
            <XAxis type="number" hide />
            <YAxis type="category" dataKey="label" width={104} tickLine={false} axisLine={false} />
            <ChartTooltip cursor={false} content={<ChartTooltipContent hideLabel />} />
            <Bar dataKey="count" fill="var(--color-count)" radius={5} barSize={20}>
              <LabelList position="right" offset={8} className="fill-foreground" fontSize={12} />
            </Bar>
          </BarChart>
        </ChartContainer>
      )}

      {data.topSources.length > 0 && (
        <div className={cn(UI_STACK.xs, "border-t border-border/40 pt-3")}>
          <p className={UI_TEXT.labelMuted}>Top sources</p>
          <ul className={UI_STACK.xs}>
            {data.topSources.map((source) => (
              <li key={source.source} className="flex justify-between gap-2">
                <span className={cn(UI_TEXT.label, "truncate")}>{source.label}</span>
                <span className={cn(UI_TEXT.numberMuted, "shrink-0")}>
                  {source.leadCount} leads · {Math.round(source.conversionPercent)}% booked
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </DashboardCard>
  );
}
