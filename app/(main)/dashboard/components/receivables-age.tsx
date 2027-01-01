"use client";

import { Cell, Label, Pie, PieChart } from "recharts";

import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import { UI_STACK, UI_TEXT } from "@/design-tokens";
import type { AgingBucketRow } from "@/lib/data/reports/reports-finance";
import { cn } from "@/lib/utils";

import DashboardCard from "./dashboard-card";

const config = { amount: { label: "Outstanding" } } satisfies ChartConfig;

const compact = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 });

/** The older the money, the deeper the brand colour. */
const SHADES = [25, 50, 75, 100].map((share) => `color-mix(in oklab, var(--primary) ${share}%, var(--card))`);

/** What is owed, split by how late it is. The list under the ring carries every figure, zeros included. */
export default function ReceivablesAge({ aging }: { aging: AgingBucketRow[] }) {
  // Currencies are never added together: the ring shows one (LKR when present).
  const currencies = [...new Set(aging.flatMap((row) => Object.keys(row.amountByCurrency)))].sort(
    (a, b) => Number(b === "LKR") - Number(a === "LKR") || a.localeCompare(b),
  );
  const currency = currencies[0] ?? "LKR";
  const slices = aging.map((row, index) => ({
    label: row.label,
    amount: row.amountByCurrency[currency] ?? 0,
    fill: SHADES[index % SHADES.length],
  }));
  const total = slices.reduce((sum, slice) => sum + slice.amount, 0);

  return (
    <DashboardCard
      title="Unpaid instalments by age"
      description={currencies.length > 1 ? `${currency}, as of now. Other currencies are in Finance` : `${currency}, as of now`}
    >
      {total === 0 ? (
        <p className={UI_TEXT.bodyMuted}>No unpaid instalments.</p>
      ) : (
        <div className={UI_STACK.sm}>
          <ChartContainer config={config} className="mx-auto aspect-square h-44">
            <PieChart accessibilityLayer>
              <ChartTooltip cursor={false} content={<ChartTooltipContent hideLabel nameKey="label" />} />
              <Pie data={slices} dataKey="amount" nameKey="label" innerRadius={56} outerRadius={80} stroke="var(--card)" strokeWidth={2} isAnimationActive={false}>
                {slices.map((slice) => (
                  <Cell key={slice.label} fill={slice.fill} />
                ))}
                <Label position="center" value={compact.format(total)} className="fill-foreground text-xl font-semibold tabular-nums" />
              </Pie>
            </PieChart>
          </ChartContainer>
          <ul className="flex flex-col divide-y divide-border/40">
            {slices.map((slice) => (
              <li key={slice.label} className="flex items-center gap-2 py-1.5">
                <span aria-hidden className="size-2 shrink-0 rounded-full" style={{ background: slice.fill }} />
                <span className={cn(UI_TEXT.meta, "flex-1")}>{slice.label}</span>
                <span className={cn(UI_TEXT.number)}>{compact.format(slice.amount)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </DashboardCard>
  );
}
