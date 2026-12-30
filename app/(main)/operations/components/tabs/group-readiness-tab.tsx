"use client";

import { FilterMenu } from "@/components/data-table/filter-menu";
import { useTableFilters } from "../../use-table-filters";
import type { ColumnDef } from "@tanstack/react-table";
import Link from "next/link";
import React, { useMemo, useState } from "react";

import { DataTable } from "@/components/data-table/data-table";
import { header } from "@/components/data-table/sortable-header";
import SectionHeading from "@/components/shared/section-heading";
import { EmptyState } from "@/components/ui/tone-badge";
import { UI_STACK, UI_TEXT } from "@/design-tokens";
import { useProgressRouter as useRouter } from "@/hooks/use-progress-router";
import {
  buildReadinessMatrixRows,
  readinessStatusTone,
  type ReadinessMatrixRow,
} from "@/lib/data/operations/operations";
import { percentTone, TONE_TEXT } from "@/lib/ui/tone";

import { useOperations } from "../../operations-store";
import { daysRemainingLabel } from "../../utils";
import StatusDot from "../status-dot";

const STATUS_LABELS: Record<string, string> = {
  READY: "Ready",
  AT_RISK: "At Risk",
  BLOCKED: "Blocked",
  NOT_STARTED: "Not Started",
};

/**
 * The cross-group readiness matrix, separate from the detailed Readiness tab inside each
 * group. Every percentage opens the queue that owns it, and each row names its main blocker.
 */
const GroupReadinessTab = () => {
  const router = useRouter();
  const { snapshot } = useOperations();
  const [search, setSearch] = useState("");
  const { filters, setFilter, clearFilters } = useTableFilters({ status: "ALL" });

  const rows = useMemo(() => buildReadinessMatrixRows(snapshot.groups), [snapshot.groups]);
  const filtered = useMemo(
    () =>
      rows.filter(
        (row) =>
          (filters.status === "ALL" || row.status === filters.status) &&
          row.groupName.toLowerCase().includes(search.trim().toLowerCase()),
      ),
    [rows, search, filters],
  );

  if (rows.length === 0) {
    return <EmptyState title="No active groups" />;
  }

  const columns: ColumnDef<ReadinessMatrixRow>[] = [
    {
      id: "group",
      header: header("Group"),
      cell: ({ row }) => (
        <div className={UI_STACK.xxs}>
          <span className={UI_TEXT.bodyStrong}>{row.original.groupName}</span>
          <span className={UI_TEXT.caption}>{daysRemainingLabel(row.original.daysUntilDeparture)}</span>
        </div>
      ),
    },
    ...rows[0].cells.map((column, index): ColumnDef<ReadinessMatrixRow> => ({
      id: column.category,
      header: header(column.label),
      cell: ({ row }) => {
        const cell = row.original.cells[index];
        if (cell.percent === null) return <span className={UI_TEXT.meta}>—</span>;
        return (
          <Link
            href={cell.href}
            onClick={(event) => event.stopPropagation()}
            className={`text-sm font-medium tabular-nums hover:underline ${TONE_TEXT[percentTone(cell.percent)]}`}
          >
            {cell.percent}%
          </Link>
        );
      },
    })),
    {
      id: "overall",
      header: header("Overall"),
      cell: ({ row }) => <span className={`${UI_TEXT.figure} font-semibold`}>{row.original.overall}%</span>,
    },
    {
      id: "status",
      header: header("Status / Blocker"),
      cell: ({ row }) => (
        <div className={`${UI_STACK.xs} max-w-64 whitespace-normal`}>
          <StatusDot
            tone={readinessStatusTone(row.original.status)}
            label={STATUS_LABELS[row.original.status] ?? row.original.status}
          />
          <span className={UI_TEXT.caption}>{row.original.primaryBlocker}</span>
        </div>
      ),
    },
  ];

  return (
    <DataTable
      heading={<SectionHeading title="Group Readiness" />}
      columns={columns}
      data={filtered}
      search={search}
      onSearchChange={setSearch}
      searchPlaceholder="Search group…"
      toolbar={
        <FilterMenu
          groups={[
            { key: "status", label: "Status", value: filters.status, options: Object.entries(STATUS_LABELS).map(([value, label]) => ({ value, label })) },
          ]}
          onChange={(key, value) => setFilter(key, value)}
          onClear={clearFilters}
        />
      }
      resetPageToken={`${search}-${filters.status}`}
      onRowClick={(row) => router.push(`/departure-groups/${row.groupId}`)}
    />
  );
};

export default GroupReadinessTab;
