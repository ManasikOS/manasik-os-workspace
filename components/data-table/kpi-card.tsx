import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import React from "react";

interface KpiCardProps {
  title: string;
  value: string;
  /** Shown on hover, e.g. the unrounded amount. */
  valueTitle?: string;
  /** Colours the figure with a status tone from `lib/ui/tone`. */
  valueClassName?: string;
  desc?: React.ReactNode;
  icon?: React.ReactNode;
  /** Makes the tile a real toggle button — used for KPI-row quick filters. */
  onSelect?: () => void;
  /** Only meaningful together with `onSelect`. */
  selected?: boolean;
}

/** One stat tile. Shared shape across every module's KPI row. */
export function KpiCard({
  title,
  value,
  valueTitle,
  valueClassName,
  desc,
  icon,
  onSelect,
  selected,
}: KpiCardProps) {
  const card = (
    <Card
      className={cn(
        "gap-0 h-full max-sm:px-3 max-sm:py-3",
        onSelect && "transition-colors group-hover/kpi:bg-muted/50",
        selected && "ring-1 ring-primary/10 bg-primary/5!",
      )}
    >
      <div className="flex gap-2 items-center">
        {icon && <div>{icon}</div>}
        <p className="text-xs font-medium text-muted-foreground">{title}</p>
      </div>{" "}
      <p
        title={valueTitle}
        className={cn(
          "mt-2 text-2xl tabular-nums font-semibold tracking-tight",
          valueClassName,
        )}
      >
        {value}
      </p>
      {desc && (
        <div className="mt-3 text-xs text-muted-foreground font-normal">
          {desc}
        </div>
      )}
    </Card>
  );

  if (!onSelect) return card;

  return (
    <button
      type="button"
      onClick={onSelect}
      className="group/kpi w-full rounded-md text-left focus-visible:outline-2 focus-visible:outline-ring"
      aria-pressed={selected}
    >
      {card}
    </button>
  );
}

export function KpiRow({
  children,
  columns = 4,
  className,
}: {
  children: React.ReactNode;
  columns?: number;
  className?: string;
}) {
  const desktopColumns =
    columns === 3
      ? "lg:grid-cols-3"
      : columns === 4
        ? "lg:grid-cols-4"
        : columns === 5
          ? "lg:grid-cols-5"
          : "lg:grid-cols-2";

  return (
    <div
      className={cn(
        "grid grid-cols-1 gap-4 sm:grid-cols-2",
        desktopColumns,
        className,
      )}
    >
      {children}
    </div>
  );
}
