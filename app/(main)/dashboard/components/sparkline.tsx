"use client";

import { Area, AreaChart } from "recharts";

import { ChartContainer, type ChartConfig } from "@/components/ui/chart";

const config = { value: { label: "Value", color: "var(--primary)" } } satisfies ChartConfig;

/** The shape of a series beside a stat, with no axes. Draws nothing until there are two real points. */
export default function Sparkline({ values }: { values: number[] }) {
  if (values.filter((value) => value > 0).length < 2) return null;
  return (
    <ChartContainer config={config} className="mt-2 aspect-auto h-10 w-full" aria-hidden>
      <AreaChart data={values.map((value) => ({ value }))} margin={{ top: 2, bottom: 2 }}>
        <Area dataKey="value" type="monotone" stroke="var(--color-value)" fill="var(--color-value)" fillOpacity={0.12} isAnimationActive={false} />
      </AreaChart>
    </ChartContainer>
  );
}
