"use client";

import { FilterMenu } from "@/components/data-table/filter-menu";
import { useTableFilters } from "../use-table-filters";
import type { ColumnDef } from "@tanstack/react-table";
import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { DataTable } from "@/components/data-table/data-table";
import { header } from "@/components/data-table/sortable-header";
import SectionHeading from "@/components/shared/section-heading";
import { Button } from "@/components/ui/button";
import { ProgressBar, ToneBadge } from "@/components/ui/tone-badge";
import { UI_ICON, UI_ROW, UI_STACK, UI_TEXT } from "@/design-tokens";
import { useProgressRouter as useRouter } from "@/hooks/use-progress-router";
import { readinessStatusTone, supplierStatusTone } from "@/lib/data/operations/operations";
import { percentTone, type Tone } from "@/lib/ui/tone";

import type { OperationsGroupSummary, OperationsServiceLine } from "../types";
import { daysRemainingLabel } from "../utils";

const STATUS_LABELS: Record<string, string> = {
  READY: "Ready",
  AT_RISK: "At Risk",
  BLOCKED: "Blocked",
  NOT_STARTED: "Not Started",
};

const GROUP_STATUS_LABELS: Record<string, string> = {
  PLANNING: "Planning",
  PREPARING: "Preparing",
  READY_TO_DEPART: "Ready to Depart",
};

function sentenceCase(status: string): string {
  return status.replaceAll("_", " ").toLowerCase().replace(/^./, (c) => c.toUpperCase());
}

/** One service shows its status; several hotels collapse into confirmed / total. */
function ServiceCell({ lines }: { lines: OperationsServiceLine[] }) {
  if (lines.length === 0) return <span className={UI_TEXT.meta}>—</span>;
  if (lines.length === 1) {
    return <ToneBadge tone={supplierStatusTone(lines[0].status)} label={sentenceCase(lines[0].status)} />;
  }
  const done = lines.filter((line) => supplierStatusTone(line.status) === "success").length;
  const tone: Tone = done === lines.length ? "success" : "warning";
  return <ToneBadge tone={tone} label={`${done}/${lines.length}`} className="tabular-nums" />;
}

/** A count of outstanding items: zero is quiet, the column header says what is counted. */
function CountCell({ count, noun }: { count: number; noun: string }) {
  if (count === 0) return <span className={UI_TEXT.meta}>Clear</span>;
  return (
    <span className="inline-flex justify-end" title={`${count} ${noun}`}>
      <ToneBadge tone="warning" label={String(count)} className="tabular-nums" />
      <span className="sr-only"> {noun}</span>
    </span>
  );
}

const COLUMNS: ColumnDef<OperationsGroupSummary>[] = [
  {
    id: "group",
    header: header("Group"),
    cell: ({ row: { original: g } }) => (
      <div>
        <p className={UI_TEXT.bodyStrong}>{g.groupName}</p>
        <p className={`${UI_TEXT.caption} tabular-nums`}>
          {daysRemainingLabel(g.daysUntilDeparture)} · {g.pilgrimCount}/{g.capacity} ·{" "}
          {GROUP_STATUS_LABELS[g.groupStatus] ?? g.groupStatus}
        </p>
      </div>
    ),
  },
  {
    id: "readiness",
    meta: { align: "right" },
    header: header("Readiness"),
    cell: ({ row: { original: g } }) => (
      <div className={`${UI_STACK.field} ml-auto w-32 tabular-nums`}>
        <div className={`${UI_ROW.between} gap-2`}>
          <ToneBadge
            tone={readinessStatusTone(g.readinessStatus)}
            label={STATUS_LABELS[g.readinessStatus] ?? g.readinessStatus}
          />
          <span className={UI_TEXT.number}>{g.readinessScore}%</span>
        </div>
        <ProgressBar percent={g.readinessScore} tone={percentTone(g.readinessScore)} className="h-0.5" />
      </div>
    ),
  },
  {
    id: "flights",
    header: header("Flights"),
    cell: ({ row }) => <ServiceCell lines={row.original.serviceLines.filter((line) => line.tab === "flights")} />,
  },
  {
    id: "hotels",
    header: header("Hotels"),
    cell: ({ row }) => <ServiceCell lines={row.original.serviceLines.filter((line) => line.tab === "hotels")} />,
  },
  {
    id: "visa",
    meta: { align: "right" },
    header: header("Visa due"),
    cell: ({ row }) => <CountCell count={row.original.visaPendingCount} noun="pending" />,
  },
  {
    id: "payments",
    meta: { align: "right" },
    header: header("Overdue pay"),
    cell: ({ row }) =>
      row.original.paymentsOverdueCount === null ? (
        <span className={UI_TEXT.meta}>—</span>
      ) : (
        <CountCell count={row.original.paymentsOverdueCount} noun="overdue" />
      ),
  },
  {
    id: "guide",
    header: header("Guide"),
    cell: ({ row }) => (
      <ToneBadge
        tone={row.original.primaryGuideName ? "success" : "danger"}
        label={row.original.primaryGuideName ? "Yes" : "None"}
      />
    ),
  },
  {
    id: "actions",
    header: header(""),
    cell: ({ row }) => (
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label={`Open ${row.original.groupName}`}
        render={<Link href={`/departure-groups/${row.original.id}`} />}
        onClick={(event) => event.stopPropagation()}
      >
        <ArrowRight className={UI_ICON.sm} />
      </Button>
    ),
  },
];

interface UpcomingGroupsBoardProps {
  groups: OperationsGroupSummary[];
  onSeeAll: () => void;
}

/** One row per group, sorted by departure date: the Overview tab's mission control board. */
const UpcomingGroupsBoard = ({ groups, onSeeAll }: UpcomingGroupsBoardProps) => {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const { filters, setFilter, clearFilters } = useTableFilters("upcoming", { readiness: "ALL", guide: "ALL" });
  const rows = groups.filter(
    (g) =>
      (filters.readiness === "ALL" || g.readinessStatus === filters.readiness) &&
      (filters.guide === "ALL" || (g.primaryGuideName ? "ASSIGNED" : "UNASSIGNED") === filters.guide) &&
      g.groupName.toLowerCase().includes(search.trim().toLowerCase()),
  );

  return (
    <DataTable
      columns={COLUMNS}
      hidePaginationWhenFits
      data={rows}
      search={search}
      onSearchChange={setSearch}
      searchPlaceholder="Search group…"
      toolbar={
        <FilterMenu
          groups={[
            { key: "readiness", label: "Readiness", value: filters.readiness, options: Object.entries(STATUS_LABELS).map(([value, label]) => ({ value, label })) },
            { key: "guide", label: "Guide", value: filters.guide, options: [{ value: "ASSIGNED", label: "Assigned" }, { value: "UNASSIGNED", label: "Unassigned" }] },
          ]}
          onChange={(key, value) => setFilter(key, value)}
          onClear={clearFilters}
        />
      }
      resetPageToken={`${search}-${JSON.stringify(filters)}`}
      emptyMessage={groups.length ? "No groups match." : "No active groups."}
      onRowClick={(g) => router.push(`/departure-groups/${g.id}`)}
      heading={
        <SectionHeading
          title="Upcoming Groups"
          act={
            <Button variant="ghost" size="sm" onClick={onSeeAll}>
              View all →
            </Button>
          }
        />
      }
    />
  );
};

export default UpcomingGroupsBoard;
