"use client";

import { Area, AreaChart, CartesianGrid, XAxis } from "recharts";

import { formatCurrency } from "@/app/(main)/departure-groups/utils";
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import type { BusinessHealthData } from "@/lib/types/dashboard";

const chartConfig = {
  bookedValue: {
    label: "Booked value",
    color: "var(--chart-1)",
  },
  cashCollected: {
    label: "Cash collected",
    color: "var(--chart-2)",
  },
} satisfies ChartConfig;

export function RevenueChart({ points }: { points: BusinessHealthData["revenueTrend"] }) {
  return (
    <div className="pt-0">
      <ChartContainer
        config={chartConfig}
        className="aspect-auto h-[250px] w-full"
      >
        <AreaChart data={points}>
          <defs>
            <linearGradient id="fillBookedValue" x1="0" y1="0" x2="0" y2="1">
              <stop
                offset="5%"
                stopColor="var(--color-bookedValue)"
                stopOpacity={0.8}
              />
              <stop
                offset="95%"
                stopColor="var(--color-bookedValue)"
                stopOpacity={0.1}
              />
            </linearGradient>
            <linearGradient id="fillCashCollected" x1="0" y1="0" x2="0" y2="1">
              <stop
                offset="5%"
                stopColor="var(--color-cashCollected)"
                stopOpacity={0.8}
              />
              <stop
                offset="95%"
                stopColor="var(--color-cashCollected)"
                stopOpacity={0.1}
              />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} />
          <XAxis
            dataKey="bucketLabel"
            tickLine={false}
            axisLine={false}
            tickMargin={8}
            minTickGap={32}
          />
          <ChartTooltip
            cursor={false}
            content={
              <ChartTooltipContent
                formatter={(value, name) =>
                  `${chartConfig[name as keyof typeof chartConfig]?.label ?? name}: ${formatCurrency(Number(value))}`
                }
              />
            }
          />
          <Area
            dataKey="bookedValue"
            type="monotone"
            fill="url(#fillBookedValue)"
            stroke="var(--color-bookedValue)"
          />
          <Area
            dataKey="cashCollected"
            type="monotone"
            fill="url(#fillCashCollected)"
            stroke="var(--color-cashCollected)"
          />
          <ChartLegend content={<ChartLegendContent />} />
        </AreaChart>
      </ChartContainer>
    </div>
  );
}
