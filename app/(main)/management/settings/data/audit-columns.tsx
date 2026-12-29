"use client";

import type { ColumnDef } from "@tanstack/react-table";
import { format } from "date-fns";

import { header } from "@/components/data-table/sortable-header";
import { AUDIT_SOURCE_LABELS } from "@/lib/data/settings/settings-copy";
import type { AuditLogRow } from "@/lib/types/settings";

import { ActorChip } from "@/components/ui/copilot-mark";
export function auditActionLabel(action: string) {
  if (!/^[A-Z][A-Z_0-9]+$/.test(action)) return action;
  return action.charAt(0) + action.slice(1).toLowerCase().replaceAll("_", " ");
}

export const auditLogColumns: ColumnDef<AuditLogRow>[] = [
  {
    id: "date",
    header: header("Date"),
    cell: ({ row }) => (
      <span className="text-xs text-muted-foreground whitespace-nowrap">
        {format(new Date(row.original.created_at), "PP p")}
      </span>
    ),
  },
  {
    id: "user",
    header: header("User"),
    cell: ({ row }) => <ActorChip name={row.original.actor_name_snapshot} inline />,
  },
  {
    id: "action",
    header: header("Action"),
    cell: ({ row }) => <span title={row.original.action}>{auditActionLabel(row.original.action)}</span>,
  },
  {
    id: "entity",
    header: header("Entity"),
    cell: ({ row }) => (
      <div className="flex flex-col gap-0.5">
        <span>{row.original.entity_label}</span>
        <span className="text-xs text-muted-foreground">{AUDIT_SOURCE_LABELS[row.original.source] ?? row.original.source}</span>
      </div>
    ),
  },
  {
    id: "branch",
    header: header("Branch"),
    cell: ({ row }) => <span className="text-xs text-muted-foreground">{row.original.branch ?? "—"}</span>,
  },
];
