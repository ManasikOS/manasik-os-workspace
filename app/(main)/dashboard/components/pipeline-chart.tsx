"use client";

import * as React from "react";
import { Label, Pie, PieChart, Sector } from "recharts";
import type { PieSectorShapeProps } from "recharts/types/polar/Pie";

import {
  ChartContainer,
  ChartStyle,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { PipelineData } from "@/lib/types/dashboard";

const CHART_ID = "pipeline-sources";

/** Leads by source. `sources` are the top sources the panel already lists, so the donut and the list always agree. */
export function PipelineChart({ sources }: { sources: PipelineData["topSources"] }) {
  const [selected, setSelected] = React.useState<string | null>(null);
  const activeIndex = Math.max(0, sources.findIndex((row) => row.source === selected));
  const active = sources[activeIndex];

  const chartConfig: ChartConfig = Object.fromEntries(
    sources.map((row, index) => [row.source, { label: row.label, color: `var(--chart-${(index % 5) + 1})` }]),
  );
  const chartData = sources.map((row) => ({
    source: row.source,
    leadCount: row.leadCount,
    fill: `var(--color-${row.source})`,
  }));

  const renderPieShape = React.useCallback(
    ({ index, outerRadius = 0, ...props }: PieSectorShapeProps) => {
      if (index === activeIndex) {
        return (
          <g>
            <Sector {...props} outerRadius={outerRadius + 10} />
            <Sector
              {...props}
              outerRadius={outerRadius + 25}
              innerRadius={outerRadius + 12}
            />
          </g>
        );
      }

      return <Sector {...props} outerRadius={outerRadius} />;
    },
    [activeIndex],
  );

  if (!active) return null;

  return (
    <div data-chart={CHART_ID} className="flex flex-col">
      <ChartStyle id={CHART_ID} config={chartConfig} />
      <Select value={active.source} onValueChange={(value) => setSelected(value as string)}>
        <SelectTrigger
          className="ml-auto h-7 w-[130px] rounded-lg pl-2.5"
          aria-label="Select a lead source"
        >
          <SelectValue>{active.label}</SelectValue>
        </SelectTrigger>
        <SelectContent align="end" className="rounded-xl">
          {sources.map((row) => (
            <SelectItem
              key={row.source}
              value={row.source}
              className="rounded-lg [&_span]:flex"
            >
              <div className="flex items-center gap-2 text-xs">
                <span
                  className="flex h-3 w-3 shrink-0 rounded-xs"
                  style={{ backgroundColor: chartConfig[row.source]?.color }}
                />
                {row.label}
              </div>
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <ChartContainer
        id={CHART_ID}
        config={chartConfig}
        className="mx-auto aspect-square w-full max-w-[300px]"
      >
        <PieChart>
          <ChartTooltip
            cursor={false}
            content={<ChartTooltipContent hideLabel />}
          />
          <Pie
            data={chartData}
            dataKey="leadCount"
            nameKey="source"
            innerRadius={60}
            strokeWidth={5}
            shape={renderPieShape}
          >
            <Label
              content={({ viewBox }) => {
                if (viewBox && "cx" in viewBox && "cy" in viewBox) {
                  return (
                    <text
                      x={viewBox.cx}
                      y={viewBox.cy}
                      textAnchor="middle"
                      dominantBaseline="middle"
                    >
                      <tspan
                        x={viewBox.cx}
                        y={viewBox.cy}
                        className="fill-foreground text-3xl font-bold"
                      >
                        {active.leadCount.toLocaleString("en-US")}
                      </tspan>
                      <tspan
                        x={viewBox.cx}
                        y={(viewBox.cy || 0) + 24}
                        className="fill-muted-foreground"
                      >
                        {active.leadCount === 1 ? "lead" : "leads"}
                      </tspan>
                    </text>
                  );
                }
              }}
            />
          </Pie>
        </PieChart>
      </ChartContainer>
    </div>
  );
}
