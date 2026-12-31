"use client";

import React, { useMemo, useState } from "react";
import { CalendarDays, Eye, Users } from "lucide-react";
import { useProgressRouter as useRouter } from "@/hooks/use-progress-router";

import { Button } from "@/components/ui/button";
import {
  Tabs,
  TabsList,
  TabsTrigger,
} from "@/components/animate-ui/components/animate/tabs";
import { ToneBadge, ProgressBar, EmptyState } from "@/components/ui/tone-badge";
import type { DepartureGroupUsingPackage } from "@/lib/data/packages/packages-repository";
import {
  GROUP_STATUS_LABELS,
  SALES_STATUS_LABELS,
  groupStatusTone,
  salesTone,
  formatDate,
  formatCurrency,
} from "@/app/(main)/departure-groups/utils";
import type {
  DepartureGroupStatus,
  GroupSalesStatus,
} from "@/app/(main)/departure-groups/types";
import { Card } from "@/components/ui/card";
import SectionHeading from "@/components/shared/section-heading";
import { UI_ICON, UI_ROW, UI_STACK, UI_TEXT } from "@/design-tokens";

/**
 * Every group falls into exactly one bucket — `archived` wins over status,
 * and a terminal status wins over "still live" — so the filter pills below
 * always partition the list rather than letting a group double-count under
 * two tabs at once. See docs/modules/packages-production-readiness-plan.md, Phase
 * 3 item 4 (finding C10): previously this tab had no filter at all, mixing
 * groups that departed years ago with the ones actually selling right now.
 */
type GroupBucket = "live" | "completed" | "cancelled" | "archived";

function bucketFor(g: DepartureGroupUsingPackage): GroupBucket {
  if (g.archived) return "archived";
  if (g.groupStatus === "CANCELLED") return "cancelled";
  if (g.groupStatus === "COMPLETED" || g.groupStatus === "CLOSED")
    return "completed";
  return "live";
}

const FILTERS: { key: GroupBucket | "all"; label: string }[] = [
  { key: "all", label: "All" },
  { key: "live", label: "Live" },
  { key: "completed", label: "Completed" },
  { key: "cancelled", label: "Cancelled" },
  { key: "archived", label: "Archived" },
];

export default function GroupsTab({
  groups,
}: {
  groups: DepartureGroupUsingPackage[];
}) {
  const router = useRouter();
  const [filter, setFilter] = useState<GroupBucket | "all">("all");

  const counts = useMemo(() => {
    const tally: Record<GroupBucket, number> = {
      live: 0,
      completed: 0,
      cancelled: 0,
      archived: 0,
    };
    for (const g of groups) tally[bucketFor(g)]++;
    return tally;
  }, [groups]);

  const filtered = useMemo(
    () =>
      filter === "all" ? groups : groups.filter((g) => bucketFor(g) === filter),
    [groups, filter],
  );

  if (groups.length === 0) {
    return (
      <EmptyState
        icon={<Users className="size-6" />}
        title="No departure groups built from this package yet"
        description="Departure groups created from this template will appear here with their live seat counts and status."
      />
    );
  }

  return (
    <Card className="gap-4">
      <SectionHeading title="Departure Groups" />

      {/* A row of its own: the tab list measures its parent to decide what fits. */}
      <div className="max-w-full">
        <Tabs
          value={filter}
          onValueChange={(value) => setFilter(value as GroupBucket | "all")}
        >
          <TabsList
            aria-label="Filter departure groups"
            // Bare pills: the card is already the frame.
            className="bg-transparent! dark:bg-transparent! border-none! shadow-none! p-0!"
          >
            {FILTERS.map(({ key, label }) => {
              const count = key === "all" ? groups.length : counts[key];
              return (
                <TabsTrigger key={key} value={key}>
                  {label}
                  <span className="tabular-nums opacity-70">{count}</span>
                </TabsTrigger>
              );
            })}
          </TabsList>
        </Tabs>
      </div>

      {filtered.length === 0 ? (
        <EmptyState title="No departure groups in this view" />
      ) : (
        <ul className="flex flex-col divide-y divide-border/30">
          {filtered.map((g) => {
            const status = g.groupStatus as DepartureGroupStatus;
            const sales = g.salesStatus as GroupSalesStatus;
            const filledPercent =
              g.capacity > 0
                ? Math.round((g.bookedSeats / g.capacity) * 100)
                : 0;
            return (
              <li
                key={g.id}
                className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3 first:pt-0 last:pb-0"
              >
                <div className={`${UI_STACK.xs} min-w-48 flex-1`}>
                  <div className={UI_ROW.default}>
                    <p className={`${UI_TEXT.bodyStrong} truncate`}>
                      {g.groupName}
                    </p>
                    <span className={`${UI_TEXT.micro} shrink-0 whitespace-nowrap tabular-nums`}>
                      {g.groupCode}
                    </span>
                  </div>
                  <p className={`${UI_TEXT.meta} ${UI_ROW.icon}`}>
                    <CalendarDays className={UI_ICON.xs} />
                    {formatDate(g.departureDate)}
                  </p>
                </div>

                <div className={UI_ROW.actions}>
                  <ToneBadge
                    tone={groupStatusTone(status)}
                    label={GROUP_STATUS_LABELS[status] ?? g.groupStatus}
                  />
                  <ToneBadge
                    tone={salesTone(sales)}
                    label={SALES_STATUS_LABELS[sales] ?? g.salesStatus}
                  />
                </div>

                <div className={`${UI_STACK.xs} w-32`}>
                  <span className={UI_TEXT.number}>
                    {g.bookedSeats} / {g.capacity}
                  </span>
                  <ProgressBar
                    percent={filledPercent}
                    tone="brand"
                    className="h-1"
                  />
                </div>

                {g.expectedRevenue !== null && (
                  <div className="w-28 text-right">
                    <p className={UI_TEXT.number}>
                      {formatCurrency(g.expectedRevenue, g.currency ?? undefined)}
                    </p>
                    <p className={UI_TEXT.micro}>revenue</p>
                  </div>
                )}

                <Button
                  variant="ghost"
                  size="sm"
                  aria-label={`Open ${g.groupName}`}
                  onClick={() => router.push(`/departure-groups/${g.id}`)}
                >
                  <Eye className={UI_ICON.sm} /> Open
                </Button>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
