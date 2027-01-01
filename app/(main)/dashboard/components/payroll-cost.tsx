"use client";

import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";

import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import { EmptyState } from "@/components/ui/tone-badge";
import { monthLabel } from "@/lib/data/payroll/payroll";

import DashboardCard from "./dashboard-card";

const compact = new Intl.NumberFormat("en", { notation: "compact" });

/** Net pay for each of the last 12 months that has a pay run. */
export default function PayrollCost({ points, currency }: { points: { month: string; total: number }[]; currency: string }) {
  const config = { total: { label: `Net pay (${currency})`, color: "var(--primary)" } } satisfies ChartConfig;

  return (
    <DashboardCard title="Pay by month" description={`Net salaries and trip fees, ${currency}`} href="/payroll">
      {points.length === 0 ? (
        <EmptyState title="No pay runs yet" />
      ) : (
        <ChartContainer config={config} className="aspect-auto h-56 w-full">
          <BarChart accessibilityLayer data={points.map((p) => ({ ...p, label: monthLabel(p.month).slice(0, 3) }))}>
            <CartesianGrid vertical={false} />
            <XAxis dataKey="label" tickLine={false} axisLine={false} />
            <YAxis width={40} tickLine={false} axisLine={false} tickFormatter={(value: number) => compact.format(value)} />
            <ChartTooltip cursor={false} content={<ChartTooltipContent />} />
            <Bar dataKey="total" fill="var(--color-total)" radius={5} maxBarSize={32} isAnimationActive={false} />
          </BarChart>
        </ChartContainer>
      )}
    </DashboardCard>
  );
}
