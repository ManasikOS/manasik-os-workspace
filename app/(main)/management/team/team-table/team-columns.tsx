"use client";

import type { ColumnDef } from "@tanstack/react-table";
import { MoreHorizontal } from "lucide-react";
import React from "react";

import type { DataTableSort } from "@/components/data-table/data-table";
import { header, sortableHeader } from "@/components/data-table/sortable-header";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { PersonChip, ToneBadge } from "@/components/ui/tone-badge";
import { UI_ICON, UI_STACK, UI_TEXT } from "@/design-tokens";

import {
  ACCOUNT_STATUS_LABELS,
  ROLE_LABELS,
  accountStatusTone,
  branchLabel,
  effectiveAccountStatus,
  formatLastActive,
  isSeasonalExpired,
  workloadBand,
  workloadTone,
} from "../utils";
import type { TeamCapabilities, TeamMemberListItem } from "../types";

export interface TeamRowActions {
  onOpen: (row: TeamMemberListItem) => void;
  onEdit: (row: TeamMemberListItem) => void;
  onAssignGroup: (row: TeamMemberListItem) => void;
  onChangeRole: (row: TeamMemberListItem) => void;
  onExtendAccess: (row: TeamMemberListItem) => void;
  onDeactivate: (row: TeamMemberListItem) => void;
  onReactivate: (row: TeamMemberListItem) => void;
}

export function buildTeamColumns(
  actions: TeamRowActions,
  nowIso: string,
  can: TeamCapabilities,
  sort: DataTableSort,
  onSortChange: (sort: DataTableSort) => void,
): ColumnDef<TeamMemberListItem>[] {
  const columns: ColumnDef<TeamMemberListItem>[] = [
    {
      id: "teamMember",
      header: sortableHeader("Team Member", "fullName", sort, onSortChange),
      cell: ({ row }) => {
        const item = row.original;
        return (
          <div className={`${UI_STACK.xxs} min-w-0 max-w-56`}>
            <PersonChip name={item.fullName} />
            <span className={`${UI_TEXT.caption} truncate pl-8`}>{item.whatsapp || item.email}</span>
          </div>
        );
      },
    },
    {
      id: "role",
      header: sortableHeader("Role", "role", sort, onSortChange),
      cell: ({ row }) => (
        <div className={`${UI_STACK.xs} items-start max-md:items-end`}>
          <ToneBadge tone="neutral" label={ROLE_LABELS[row.original.role]} />
          <span className={UI_TEXT.caption}>{branchLabel(row.original.branch)}</span>
        </div>
      ),
    },
    {
      id: "status",
      header: header("Status"),
      cell: ({ row }) => {
        const status = effectiveAccountStatus(row.original, nowIso);
        return <ToneBadge tone={accountStatusTone(status)} label={ACCOUNT_STATUS_LABELS[status]} />;
      },
    },
    {
      id: "assignedGroups",
      header: header("Assigned Groups"),
      cell: ({ row }) => {
        const item = row.original;
        if (item.assignedGroupCount === 0) return <span className={UI_TEXT.meta}>—</span>;
        const names = item.primaryGroups.map((g) => g.groupName).slice(0, 2).join(", ");
        return (
          <div className={UI_STACK.xxs}>
            <span className={UI_TEXT.number}>
              {item.assignedGroupCount} group{item.assignedGroupCount === 1 ? "" : "s"}
            </span>
            <span className={`${UI_TEXT.caption} max-w-44 truncate`} title={names}>{names}</span>
          </div>
        );
      },
    },
    {
      id: "openTasks",
      header: sortableHeader("Open Tasks", "openTaskCount", sort, onSortChange),
      cell: ({ row }) => {
        const item = row.original;
        const band = workloadBand(item.openTaskCount);
        return (
          <div className={UI_STACK.xxs}>
            <span className={UI_TEXT.number}>{item.openTaskCount} task{item.openTaskCount === 1 ? "" : "s"}</span>
            <span className={UI_TEXT.caption}>
              {item.overdueTaskCount > 0 ? (
                <span className="text-destructive">{item.overdueTaskCount} overdue</span>
              ) : item.dueTodayCount > 0 ? (
                `${item.dueTodayCount} due today`
              ) : band !== "LOW" ? (
                <ToneBadge tone={workloadTone(band)} label={band === "OVERLOADED" ? "Overloaded" : band} className="px-1.5 py-0.5" />
              ) : (
                "On track"
              )}
            </span>
          </div>
        );
      },
    },
    {
      id: "lastActive",
      header: sortableHeader("Last Active", "lastActiveAt", sort, onSortChange),
      cell: ({ row }) => <span className={UI_TEXT.meta}>{formatLastActive(row.original, nowIso)}</span>,
    },
    {
      id: "actions",
      header: header(""),
      meta: { pin: "right" },
      cell: ({ row }) => {
        const item = row.original;
        return (
          <div className="flex justify-end" onClick={(e) => e.stopPropagation()}>
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button variant="ghost" size="icon" aria-label={`Actions for ${item.fullName}`}>
                    <MoreHorizontal className={UI_ICON.md} />
                  </Button>
                }
              />
              <DropdownMenuContent align="end">
                <DropdownMenuItem onClick={() => actions.onOpen(item)}>Open profile</DropdownMenuItem>
                {can.editProfile && <DropdownMenuItem onClick={() => actions.onEdit(item)}>Edit</DropdownMenuItem>}
                {can.assignGroups && (
                  <DropdownMenuItem onClick={() => actions.onAssignGroup(item)}>Assign group</DropdownMenuItem>
                )}
                {can.changeRole && (
                  <DropdownMenuItem onClick={() => actions.onChangeRole(item)}>Change role</DropdownMenuItem>
                )}
                {can.editProfile && isSeasonalExpired(item, nowIso) && (
                  <DropdownMenuItem onClick={() => actions.onExtendAccess(item)}>Extend access</DropdownMenuItem>
                )}
                {can.deactivateStaff && item.status !== "DEACTIVATED" && (
                  <DropdownMenuItem onClick={() => actions.onDeactivate(item)} className="text-destructive">
                    Deactivate
                  </DropdownMenuItem>
                )}
                {can.deactivateStaff && item.status === "DEACTIVATED" && (
                  <DropdownMenuItem onClick={() => actions.onReactivate(item)}>Reactivate</DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        );
      },
    },
  ];

  return columns;
}
