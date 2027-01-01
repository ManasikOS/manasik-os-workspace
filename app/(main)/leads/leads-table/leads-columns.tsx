"use client";

import { useDataLabel } from "@/lib/i18n/use-data-label";
import type { LeadWords } from "../use-lead-text";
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
  formatCurrencyLKR,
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
  showValue: boolean,
  words: LeadWords,
): ColumnDef<LeadListItem>[] {
  const { t, label } = words;
  const columns: ColumnDef<LeadListItem>[] = [
    {
      id: "lead",
      header: sortableHeader(t("columns.lead"), "name", sort, onSortChange),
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
                  label={label(TEMPERATURE_LABELS[lead.temperature])}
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
      header: header(t("columns.interest")),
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
              {words.party(lead.adults, lead.children)}
            </span>
          </div>
        );
      },
    },
    {
      id: "package",
      header: header(t("columns.package")),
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
            {label(lead.packageName)}
          </span>
        );
      },
    },
    {
      id: "stage",
      header: sortableHeader(t("columns.stage"), "stage", sort, onSortChange),
      cell: ({ row }) => {
        const lead = row.original;
        const tone = STAGE_TONES[lead.stage];

        return (
          <DropdownMenu>
            <DropdownMenuTrigger
              onClick={(event) => event.stopPropagation()}
              aria-label={t("columns.changeStage", { stage: label(STAGE_LABELS[lead.stage]) })}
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
                  {label(STAGE_LABELS[lead.stage])}
                </Button>
              }
            />
            <DropdownMenuContent
              align="start"
              onClick={(event) => event.stopPropagation()}
            >
              <DropdownMenuLabel>{words.t("list.moveToStage")}</DropdownMenuLabel>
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
                  {label(STAGE_LABELS[stage])}
                </DropdownMenuItem>
              ))}
              <DropdownMenuSeparator />
              <DropdownMenuItem
                variant="destructive"
                onClick={() => actions.onMarkLost(lead)}
              >
                <Ban /> {t("menu.markLost")}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        );
      },
    },
    {
      id: "owner",
      header: sortableHeader(t("columns.owner"), "owner", sort, onSortChange),
      cell: ({ row }) => <PersonChip name={label(row.original.assignedToName)} />,
    },
    {
      id: "followUp",
      header: sortableHeader(t("columns.followUp"), "followUp", sort, onSortChange),
      cell: ({ row }) => {
        const lead = row.original;
        const due = words.followUp(
          lead.nextFollowUpAt,
          lead.daysUntilFollowUp,
        );

        if (lead.isClosed) {
          return (
            <span className={`${UI_ROW.tight} ${UI_TEXT.meta}`}>
              <CheckCircle2
                className={cn("size-3 shrink-0", TONE_TEXT.success)}
              />
              {t(lead.stage === "LOST" ? "columns.closedLost" : "columns.closedConverted")}
            </span>
          );
        }

        if (lead.followUpStatus === "NONE") {
          return (
            <span className={`${UI_ROW.tight} ${UI_TEXT.meta}`}>
              <CalendarClock className={`${UI_ICON.xs} shrink-0`} />
              {t("columns.noFollowUp")}
            </span>
          );
        }

        const Icon = lead.followUpStatus === "OVERDUE" ? AlertCircle : Clock;

        return (
          <ToneBadge
            tone={FOLLOW_UP_TONES[lead.followUpStatus]}
            icon={<Icon className={`${UI_ICON.xs} shrink-0`} />}
            label={due}
            className="rounded-sm px-2 py-0.5"
          />
        );
      },
    },
    {
      id: "value",
      header: sortableHeader(t("columns.value"), "value", sort, onSortChange),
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
      header: () => <span className="sr-only">{t("columns.actions")}</span>,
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
                  aria-label={t("columns.actionsFor", { name: lead.name })}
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
  const label = useDataLabel();
  return (
    <Badge variant="outline" className="gap-1 text-[11px]">
      {lead.journeyType === "HAJJ" && (
        // eslint-disable-next-line no-restricted-syntax -- Hajj journey-type marker, not a status/severity signal
        <Sparkles className={cn(UI_ICON.xs, "text-amber-500")} />
      )}
      {label(JOURNEY_TYPE_LABELS[lead.journeyType])}
    </Badge>
  );
}
