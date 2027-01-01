"use client";

import { Bar, BarChart, LabelList, XAxis, YAxis } from "recharts";

import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";

const config = { count: { label: "Count", color: "var(--primary)" } } satisfies ChartConfig;

/** A count per status, one bar each — the label names the status, so colour carries nothing. */
export default function StatusChart({ rows }: { rows: { label: string; count: number }[] }) {
  return (
    <ChartContainer config={config} className="aspect-auto w-full" style={{ height: rows.length * 32 }}>
      <BarChart accessibilityLayer data={rows.map((row) => ({ ...row, text: String(row.count) }))} layout="vertical" margin={{ right: 32 }}>
        <XAxis type="number" hide />
        <YAxis type="category" dataKey="label" width={136} tickLine={false} axisLine={false} />
        <ChartTooltip cursor={false} content={<ChartTooltipContent hideLabel />} />
        <Bar dataKey="count" minPointSize={2} fill="var(--color-count)" radius={5} barSize={16}>
          <LabelList dataKey="text" position="right" offset={8} className="fill-foreground" fontSize={12} />
        </Bar>
      </BarChart>
    </ChartContainer>
  );
}
