"use client";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  header,
  sortableHeader,
} from "@/components/data-table/sortable-header";
import type { DataTableSort } from "@/components/data-table/data-table";
import { PersonChip, ToneBadge } from "@/components/ui/tone-badge";
import { TONE_BAR, TONE_CLASS, TONE_TEXT } from "@/lib/ui/tone";
import { cn } from "@/lib/utils";
import type { ColumnDef } from "@tanstack/react-table";
import {
  AlertCircle,
  Ban,
  CalendarClock,
  CheckCircle2,
  Clock,
  MoreHorizontal,
  Sparkles,
  TrendingUp,
  Users,
} from "lucide-react";
import React from "react";

import type { StaffRow } from "@/lib/types/leads";
import type { LeadListItem, LeadStage } from "../types";
import { DROPDOWN_SLOTS, LeadActionMenuItems } from "./lead-action-menu-items";
import {
  ACTIVE_STAGE_ORDER,
  FOLLOW_UP_TONES,
  JOURNEY_TYPE_LABELS,
  STAGE_LABELS,
  STAGE_TONES,
  TEMPERATURE_LABELS,
  TEMPERATURE_TONES,
  followUpLabel,
  formatCurrencyLKR,
  partySizeLabel,
  type LeadSort,
  type LeadSortField,
} from "../utils";
import { UI_ICON, UI_ROW, UI_STACK, UI_TEXT } from "@/design-tokens";

export interface LeadRowActions {
  onOpen: (lead: LeadListItem) => void;
  onLogContact: (lead: LeadListItem) => void;
  onChangeStage: (lead: LeadListItem, stage: LeadStage) => void;
  onAssign: (lead: LeadListItem, staffId: string) => void;
  onMarkLost: (lead: LeadListItem) => void;
}

/** Which sort field each column header drives, for `aria-sort` on the `<th>`. */
export const LEAD_COLUMN_SORT_FIELDS: Record<string, LeadSortField> = {
  lead: "name",
  stage: "stage",
  owner: "owner",
  followUp: "followUp",
  value: "value",
};

/** Stages offered in the inline stage menu. Terminal stages have their own guarded actions. */
const SELECTABLE_STAGES = ACTIVE_STAGE_ORDER;

export function buildLeadColumns(
  actions: LeadRowActions,
  sort: LeadSort,
  onSortChange: (sort: DataTableSort) => void,
  staffOptions: StaffRow[],
  /** Roles that never see money get no "Est. Value" column. */
  showValue = true,
): ColumnDef<LeadListItem>[] {
  const columns: ColumnDef<LeadListItem>[] = [
    {
      id: "lead",
      header: sortableHeader("Lead Info", "name", sort, onSortChange),
      cell: ({ row }) => {
        const lead = row.original;
        return (
          <div className="flex items-start gap-3 py-1">
            <div
              className={cn(
                "size-9 rounded-full flex items-center justify-center font-semibold text-xs shrink-0",
                lead.avatarTone,
              )}
              aria-hidden
            >
              {lead.initials}
            </div>
            <div className="flex flex-col min-w-0">
              <span className={`${UI_ROW.icon} ${UI_TEXT.bodyStrong} group-hover:text-primary transition-colors tracking-tight truncate`}>
                {lead.name}
                <ToneBadge
                  tone={TEMPERATURE_TONES[lead.temperature]}
                  label={TEMPERATURE_LABELS[lead.temperature]}
                  className={`${UI_TEXT.micro} px-1.5 py-0.5`}
                />
              </span>
              <div className={`${UI_ROW.default} ${UI_TEXT.meta} mt-1`}>
                <Badge
                  variant="outline"
                  className={`${UI_TEXT.micro} tabular-nums`}
                >
                  {lead.reference}
                </Badge>
                <span className="truncate">{lead.city}</span>
              </div>
            </div>
          </div>
        );
      },
    },
    {
      id: "interest",
      header: header("Interest"),
      cell: ({ row }) => {
        const lead = row.original;
        return (
          <div className={`${UI_STACK.xs} max-w-56`}>
            <span className={`${UI_ROW.icon} ${UI_TEXT.label}`}>
              {lead.journeyType === "HAJJ" && (
                // eslint-disable-next-line no-restricted-syntax -- Hajj journey-type marker, not a status/severity signal
                <Sparkles className={cn(UI_ICON.xs, "text-amber-500 shrink-0")} />
              )}
              <span className="truncate" title={lead.interestedIn}>
                {lead.interestedIn}
              </span>
            </span>
            <span className={`${UI_ROW.tight} ${UI_TEXT.caption}`}>
              <Users className={`${UI_ICON.xs} shrink-0`} />
              {partySizeLabel(lead.adults, lead.children)}
            </span>
          </div>
        );
      },
    },
    {
      id: "package",
      header: header("Desired Package"),
      cell: ({ row }) => {
        const lead = row.original;
        return (
          <span
            className={cn(
              "truncate max-w-48 inline-block",
              lead.packageId
                ? UI_TEXT.label
                : `${UI_TEXT.meta} italic`,
            )}
            title={lead.packageName}
          >
            {lead.packageName}
          </span>
        );
      },
    },
    {
      id: "stage",
      header: sortableHeader("Pipeline Stage", "stage", sort, onSortChange),
      cell: ({ row }) => {
        const lead = row.original;
        const tone = STAGE_TONES[lead.stage];

        return (
          <DropdownMenu>
            <DropdownMenuTrigger
              onClick={(event) => event.stopPropagation()}
              aria-label={`Change stage — currently ${STAGE_LABELS[lead.stage]}`}
              render={
                <Button
                  variant="ghost"
                  size="sm"
                  className={cn(
                    "gap-1.5 px-2.5 font-medium border-none",
                    TONE_CLASS[tone],
                  )}
                >
                  <span
                    className={cn("size-1.5 rounded-full", TONE_BAR[tone])}
                    aria-hidden
                  />
                  {STAGE_LABELS[lead.stage]}
                </Button>
              }
            />
            <DropdownMenuContent
              align="start"
              onClick={(event) => event.stopPropagation()}
            >
              <DropdownMenuLabel>Move to stage</DropdownMenuLabel>
              {SELECTABLE_STAGES.map((stage) => (
                <DropdownMenuItem
                  key={stage}
                  selected={stage === lead.stage}
                  disabled={stage === lead.stage}
                  onClick={() => actions.onChangeStage(lead, stage)}
                >
                  <span
                    className={cn(
                      "size-1.5 rounded-full",
                      TONE_BAR[STAGE_TONES[stage]],
                    )}
                    aria-hidden
                  />
                  {STAGE_LABELS[stage]}
                </DropdownMenuItem>
              ))}
              <DropdownMenuSeparator />
              <DropdownMenuItem
                variant="destructive"
                onClick={() => actions.onMarkLost(lead)}
              >
                <Ban /> Mark as Lost…
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        );
      },
    },
    {
      id: "owner",
      header: sortableHeader("Assigned", "owner", sort, onSortChange),
      cell: ({ row }) => <PersonChip name={row.original.assignedToName} />,
    },
    {
      id: "followUp",
      header: sortableHeader("Next Follow-Up", "followUp", sort, onSortChange),
      cell: ({ row }) => {
        const lead = row.original;
        const label = followUpLabel(
          lead.nextFollowUpAt,
          lead.daysUntilFollowUp,
        );

        if (lead.isClosed) {
          return (
            <span className={`${UI_ROW.tight} ${UI_TEXT.meta}`}>
              <CheckCircle2
                className={cn("size-3 shrink-0", TONE_TEXT.success)}
              />
              {lead.stage === "LOST" ? "Closed — lost" : "Closed — converted"}
            </span>
          );
        }

        if (lead.followUpStatus === "NONE") {
          return (
            <span className={`${UI_ROW.tight} ${UI_TEXT.meta}`}>
              <CalendarClock className={`${UI_ICON.xs} shrink-0`} />
              No follow-up scheduled
            </span>
          );
        }

        const Icon = lead.followUpStatus === "OVERDUE" ? AlertCircle : Clock;

        return (
          <ToneBadge
            tone={FOLLOW_UP_TONES[lead.followUpStatus]}
            icon={<Icon className={`${UI_ICON.xs} shrink-0`} />}
            label={label}
            className="rounded-sm px-2 py-0.5"
          />
        );
      },
    },
    {
      id: "value",
      header: sortableHeader("Est. Value", "value", sort, onSortChange),
      cell: ({ row }) => (
        <ToneBadge
          tone="success"
          icon={<TrendingUp className={UI_ICON.xs} />}
          label={formatCurrencyLKR(row.original.estimatedValueLkr)}
          className="tabular-nums"
        />
      ),
    },
    {
      id: "actions",
      header: () => <span className="sr-only">Actions</span>,
      cell: ({ row }) => {
        const lead = row.original;

        return (
          <DropdownMenu>
            <DropdownMenuTrigger
              onClick={(event) => event.stopPropagation()}
              render={
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Actions for ${lead.name}`}
                >
                  <MoreHorizontal />
                </Button>
              }
            />
            <DropdownMenuContent
              align="end"
              onClick={(event) => event.stopPropagation()}
            >
              <LeadActionMenuItems
                lead={lead}
                actions={actions}
                staffOptions={staffOptions}
                slots={DROPDOWN_SLOTS}
              />
            </DropdownMenuContent>
          </DropdownMenu>
        );
      },
    },
  ];
  return showValue ? columns : columns.filter((column) => column.id !== "value");
}

/** Journey badge reused by the drawer header. */
export function JourneyBadge({ lead }: { lead: LeadListItem }) {
  return (
    <Badge variant="outline" className="gap-1 text-[11px]">
      {lead.journeyType === "HAJJ" && (
        // eslint-disable-next-line no-restricted-syntax -- Hajj journey-type marker, not a status/severity signal
        <Sparkles className={cn(UI_ICON.xs, "text-amber-500")} />
      )}
      {JOURNEY_TYPE_LABELS[lead.journeyType]}
    </Badge>
  );
}
