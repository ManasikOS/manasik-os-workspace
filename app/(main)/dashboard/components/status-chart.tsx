"use client";

import { useTranslations } from "next-intl";
import { useDirection } from "@base-ui/react/direction-provider";
import { Bar, BarChart, LabelList, XAxis, YAxis } from "recharts";

import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";

/** A count per status, one bar each — the label names the status, so colour carries nothing. */
export default function StatusChart({ rows }: { rows: { label: string; count: number }[] }) {
  const t = useTranslations("dashboard");
  const rtl = useDirection() === "rtl";
  const config = { count: { label: t("count"), color: "var(--primary)" } } satisfies ChartConfig;
  return (
    <ChartContainer dir="ltr" config={config} className="aspect-auto w-full" style={{ height: rows.length * 32 }}>
      <BarChart accessibilityLayer data={rows.map((row) => ({ ...row, text: String(row.count) }))} layout="vertical" margin={rtl ? { left: 32 } : { right: 32 }}>
        <XAxis reversed={rtl} type="number" hide />
        <YAxis orientation={rtl ? "right" : "left"} type="category" dataKey="label" width={136} tickLine={false} axisLine={false} />
        <ChartTooltip cursor={false} content={<ChartTooltipContent hideLabel />} />
        <Bar dataKey="count" minPointSize={2} fill="var(--color-count)" radius={5} barSize={16}>
          <LabelList dataKey="text" position={rtl ? "left" : "right"} offset={8} className="fill-foreground" fontSize={12} />
        </Bar>
      </BarChart>
    </ChartContainer>
  );
}
