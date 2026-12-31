"use client";

import type { ColumnDef } from "@tanstack/react-table";
import { MoreHorizontal } from "lucide-react";
import React from "react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { header, sortableHeader } from "@/components/data-table/sortable-header";
import type { DataTableSort } from "@/components/data-table/data-table";
import { PersonChip, ProgressBar, ToneBadge } from "@/components/ui/tone-badge";
import { percentTone, type Tone } from "@/lib/ui/tone";

import type { PilgrimDocumentsRow } from "../pilgrim-rows";
import { daysRemainingLabel, formatDate, formatRelativeUpdated, type DocumentSort } from "../utils";

export interface PilgrimRowActions {
  onOpen: (row: PilgrimDocumentsRow) => void;
  onSendWhatsapp: (row: PilgrimDocumentsRow) => void;
}

export const PILGRIM_COLUMN_SORT_FIELDS: Record<string, string> = {
  pilgrim: "fullName",
  departureGroup: "departureDate",
  due: "dueAt",
  updated: "lastActivityAt",
};

const ATTENTION: { key: "rework" | "aiFlagged" | "awaitingReview" | "missing" | "expiringSoon"; label: string; tone: Tone }[] = [
  { key: "rework", label: "rework", tone: "danger" },
  { key: "aiFlagged", label: "AI flagged", tone: "warning" },
  { key: "awaitingReview", label: "to review", tone: "info" },
  { key: "missing", label: "missing", tone: "neutral" },
  { key: "expiringSoon", label: "expiring", tone: "warning" },
];

export function buildPilgrimColumns(
  sort: DocumentSort,
  onSortChange: (sort: DataTableSort) => void,
  nowIso: string,
  actions: PilgrimRowActions,
): ColumnDef<PilgrimDocumentsRow>[] {
  return [
    {
      id: "select",
      header: ({ table }) => (
        <Checkbox
          checked={table.getIsAllPageRowsSelected()}
          indeterminate={table.getIsSomePageRowsSelected()}
          onCheckedChange={(checked) => table.toggleAllPageRowsSelected(checked === true)}
          aria-label="Select all pilgrims on this page"
        />
      ),
      cell: ({ row }) => (
        <span onClick={(event) => event.stopPropagation()} className="flex items-center">
          <Checkbox
            checked={row.getIsSelected()}
            onCheckedChange={(checked) => row.toggleSelected(checked === true)}
            aria-label={`Select ${row.original.fullName}`}
          />
        </span>
      ),
      enableSorting: false,
    },
    {
      id: "pilgrim",
      header: sortableHeader("Pilgrim", "fullName", sort, onSortChange),
      cell: ({ row }) => (
        <div className="flex flex-col gap-0.5">
          <PersonChip name={row.original.fullName} />
          <span className="text-[11px] text-muted-foreground pl-8">{row.original.pilgrimReference}</span>
        </div>
      ),
    },
    {
      id: "departureGroup",
      header: sortableHeader("Departure Group", "departureDate", sort, onSortChange),
      cell: ({ row }) => {
        const { group, otherGroupCount } = row.original;
        return (
          <div className="flex min-w-0 max-w-44 flex-col gap-0.5">
            <span className="truncate text-sm font-medium text-foreground" title={group.groupName}>{group.groupName}</span>
            <span className="text-[11px] text-muted-foreground/70">
              {daysRemainingLabel(group.daysToDeparture)}
              {otherGroupCount > 0 && ` · +${otherGroupCount} more`}
            </span>
          </div>
        );
      },
    },
    {
      id: "progress",
      header: header("Verified"),
      cell: ({ row }) => {
        const { requiredVerified, requiredTotal } = row.original;
        const percent = requiredTotal === 0 ? 100 : Math.round((requiredVerified / requiredTotal) * 100);
        return (
          <div className="flex w-28 flex-col gap-1.5 max-md:ml-auto">
            <span className="text-xs tabular-nums text-foreground">
              {requiredVerified} of {requiredTotal}
            </span>
            <ProgressBar percent={percent} tone={percentTone(percent)} />
          </div>
        );
      },
    },
    {
      id: "attention",
      header: header("Needs Attention"),
      cell: ({ row }) => {
        const items = ATTENTION.filter(({ key }) => row.original[key] > 0);
        if (items.length === 0) return <span className="text-xs text-muted-foreground">Nothing</span>;
        return (
          <div className="flex max-w-60 flex-wrap gap-1 max-md:justify-end">
            {items.map(({ key, label, tone }) => (
              <ToneBadge key={key} tone={tone} label={`${row.original[key]} ${label}`} />
            ))}
          </div>
        );
      },
    },
    {
      id: "due",
      header: sortableHeader("Next Deadline", "dueAt", sort, onSortChange),
      cell: ({ row }) => {
        const next = row.original.nextDue;
        if (!next) return <span className="text-xs text-muted-foreground">—</span>;
        return (
          <div className="flex min-w-0 max-w-44 flex-col gap-0.5">
            <span className={next.isOverdue ? "text-xs text-destructive" : "text-xs text-foreground"}>
              {formatDate(next.dueAt)}
            </span>
            <span className="truncate text-[11px] text-muted-foreground" title={next.name}>{next.name}</span>
          </div>
        );
      },
    },
    {
      id: "assigned",
      header: header("Assigned To"),
      cell: ({ row }) => {
        const { reviewers } = row.original;
        if (reviewers.length > 1) {
          return <span className="text-xs text-foreground" title={reviewers.join(", ")}>{reviewers.length} reviewers</span>;
        }
        return <PersonChip name={reviewers[0]} fallback="Unassigned" />;
      },
    },
    {
      id: "updated",
      header: sortableHeader("Updated", "lastActivityAt", sort, onSortChange),
      cell: ({ row }) => (
        <span className="text-xs text-muted-foreground">{formatRelativeUpdated(row.original.lastActivityAt, nowIso)}</span>
      ),
    },
    {
      id: "actions",
      header: header(""),
      meta: { pin: "right" },
      cell: ({ row }) => (
        <div className="flex items-center justify-end" onClick={(event) => event.stopPropagation()}>
          <DropdownMenu>
            <DropdownMenuTrigger render={<Button variant="ghost" size="icon" aria-label={`Actions for ${row.original.fullName}`}><MoreHorizontal className="size-4" /></Button>} />
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={() => actions.onOpen(row.original)}>View documents</DropdownMenuItem>
              <DropdownMenuItem onClick={() => actions.onSendWhatsapp(row.original)}>Send WhatsApp</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      ),
      enableSorting: false,
    },
  ];
}
