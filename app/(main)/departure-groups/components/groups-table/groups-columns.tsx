"use client";

import type { useTranslations } from "next-intl";
import Link from "next/link";
import { blockerUrgencyLabel, departureBlockerHref } from "../../attention";
import {
  JOURNEY_TYPE_LABELS,
  SALES_STATUS_LABELS, formatDateTime } from "../../utils";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { DepartureGroupCapabilities } from "@/lib/access/departure-groups-access";
import type { ColumnDef } from "@tanstack/react-table";
import {
  header,
  sortableHeader,
} from "@/components/data-table/sortable-header";
import type { DataTableSort } from "@/components/data-table/data-table";
import {
  ArrowRight,
  CircleAlert,
  CircleCheck,
  MoreHorizontal,
} from "lucide-react";
import {
  GroupActionMenuItems,
  type MenuSlots,
} from "./group-action-menu-items";
import { Calendar4 } from "reicon-react";
import type { DepartureGroupListItem } from "../../types";
import {
  GroupStatusBadge,
  PersonChip,
  ProgressBar,
  ReadinessStatusBadge,
  DepartureNotRecordedBadge,
} from "../status-badges";
import { departureNotRecorded, hasDeparted } from "../../booking-intake";
import {
  departureCountdown,
  formatShortDate,
  readinessTone,
  type GroupSort,
  type GroupSortField,
} from "../../utils";
import { TONE_TEXT } from "@/lib/ui/tone";
import { cn } from "@/lib/utils";
import { UI_ICON, UI_ROW, UI_STACK, UI_TEXT } from "@/design-tokens";

/** Dropdown-flavoured slots for the shared GroupActionMenuItems. */
const DROPDOWN_SLOTS: MenuSlots = {
  MenuItem: DropdownMenuItem,
  MenuSeparator: DropdownMenuSeparator,
};

export { DROPDOWN_SLOTS };

export interface GroupRowActions {
  onOpen: (group: DepartureGroupListItem) => void;
  onEdit: (group: DepartureGroupListItem) => void;
  onAddBooking: (group: DepartureGroupListItem) => void;
  onCompareTemplate: (group: DepartureGroupListItem) => void;
  onCloseSales: (group: DepartureGroupListItem) => void;
  onCancel: (group: DepartureGroupListItem) => void;
  onArchive: (group: DepartureGroupListItem) => void;
}

/**
 * Which sort field each column header drives. Kept next to the column defs and
 * handed to the table so it can put `aria-sort` on the right `<th>` — the sort
 * state has to be announced on the column header, not on the button inside it.
 */
export const GROUP_COLUMN_SORT_FIELDS: Record<string, GroupSortField> = {
  group: "groupName",
  dates: "departureDate",
  capacity: "occupancyRate",
  status: "groupStatus",
  readiness: "readinessScore",
  blocker: "attention",
};

/** The same, for the narrower "Needs attention" columns. */
export const ATTENTION_COLUMN_SORT_FIELDS: Record<string, GroupSortField> = {
  group: "groupName",
  departure: "departureDate",
  blocker: "attention",
};

/** The row menu, shared by both column sets. */
function actionsColumn(
  can: DepartureGroupCapabilities,
  actions: GroupRowActions,
  say: GroupWords["say"],
): ColumnDef<DepartureGroupListItem> {
  return {
    id: "actions",
    meta: { pin: "right" },
    header: () => <span className="sr-only">{say("Actions")}</span>,
    cell: ({ row }) => {
      const group = row.original;
      return (
        <DropdownMenu>
          <DropdownMenuTrigger
            onClick={(event) => event.stopPropagation()}
            render={
              <Button variant="ghost" size="icon" aria-label={say("Group actions")}>
                <MoreHorizontal />
              </Button>
            }
          />
          <DropdownMenuContent
            align="end"
            onClick={(event) => event.stopPropagation()}
          >
            <GroupActionMenuItems
              group={group}
              can={can}
              actions={actions}
              slots={DROPDOWN_SLOTS}
            />
          </DropdownMenuContent>
        </DropdownMenu>
      );
    },
  };
}

/**
 * The "Needs attention" queue: which departure, what is in its way, by when and
 * whose it is. The group name and the blocker are two separate links, one to the
 * group's Overview and one to the records the blocker is about, so the rows in
 * this view are not clickable as a whole.
 */
/** The reader's words, passed in because a column builder cannot call hooks. */
export interface GroupWords {
  say: (text: string) => string;
  t: ReturnType<typeof useTranslations<"groups">>;
  locale: string;
}

export function buildAttentionColumns(
  can: DepartureGroupCapabilities,
  actions: GroupRowActions,
  sort: GroupSort,
  onSortChange: (sort: DataTableSort) => void,
  { say, t, locale }: GroupWords,
): ColumnDef<DepartureGroupListItem>[] {
  return [
    {
      id: "group",
      meta: { pin: "left" },
      header: sortableHeader(say("Group"), "groupName", sort, onSortChange),
      cell: ({ row }) => {
        const group = row.original;
        return (
          <div className={`${UI_STACK.xs} min-w-32 max-w-48 py-1 whitespace-normal`}>
            <Link
              href={`/departure-groups/${group.id}?tab=overview`}
              className={`${UI_TEXT.bodyStrong} underline-offset-2 hover:underline focus-visible:underline`}
            >
              {group.groupName}
            </Link>
            <span className={`${UI_TEXT.meta} tabular-nums`}>
              {group.groupCode}
            </span>
          </div>
        );
      },
    },
    {
      id: "departure",
      header: sortableHeader(say("Departure Date"),
        "departureDate",
        sort,
        onSortChange,
      ),
      cell: ({ row }) => {
        const group = row.original;
        return (
          <div className={UI_STACK.xs}>
            <span className="text-xs font-medium whitespace-nowrap">
              {formatShortDate(group.departureDate, locale)}
            </span>
            <span className={UI_TEXT.meta}>
              {(group.daysUntilDeparture > 1 ? t("departsIn", { days: group.daysUntilDeparture }) : group.daysUntilDeparture < -1 ? t("departedAgo", { days: -group.daysUntilDeparture }) : say(departureCountdown(group.daysUntilDeparture)))}
            </span>
          </div>
        );
      },
    },
    {
      id: "blocker",
      meta: { mobile: "stack" },
      header: sortableHeader(say("Next Blocker"), "attention", sort, onSortChange),
      cell: ({ row }) => {
        const group = row.original;
        const action = group.primaryAction;
        // The view only lists groups that have one.
        if (!action) return null;
        const more = (group.actionCount ?? 1) - 1;
        return (
          <div className={`${UI_STACK.xs} min-w-40 md:max-w-52 whitespace-normal`}>
            <Link
              href={departureBlockerHref(group.id, action)}
              className="flex items-start gap-1.5 text-xs font-medium text-foreground underline underline-offset-2"
            >
              <CircleAlert
                className={cn(
                  "size-3.5 shrink-0",
                  TONE_TEXT[action.severity === "CRITICAL" ? "danger" : "warning"],
                )}
              />
              {say(action.message)}
            </Link>
            {more > 0 && (
              <span className={`${UI_TEXT.meta} ps-5`}>{t("more", { count: more })}</span>
            )}
          </div>
        );
      },
    },
    {
      id: "deadline",
      header: header(say("Deadline")),
      cell: ({ row }) => {
        const action = row.original.primaryAction;
        if (!action?.dueAt) {
          return <span className={UI_TEXT.meta}>{say("No deadline set")}</span>;
        }
        const pressing =
          action.urgency === "OVERDUE" || action.urgency === "DUE_SOON";
        return (
          <div className={UI_STACK.xs}>
            <time dateTime={action.dueAt} className="text-xs font-medium">
              {formatDateTime(action.dueAt, locale)}
            </time>
            {action.urgency !== "UPCOMING" && (
              <span
                className={cn(
                  "text-xs font-medium",
                  TONE_TEXT[pressing ? "danger" : "warning"],
                )}
              >
                {say(blockerUrgencyLabel(action) ?? "")}
              </span>
            )}
          </div>
        );
      },
    },
    {
      id: "owner",
      header: header(say("Owner")),
      cell: ({ row }) => {
        const owner = row.original.primaryAction?.owner;
        return owner ? (
          <PersonChip name={owner} />
        ) : (
          <span className={UI_TEXT.meta}>{say("Unassigned")}</span>
        );
      },
    },
    actionsColumn(can, actions, say),
  ];
}

export function buildGroupColumns(
  can: DepartureGroupCapabilities,
  actions: GroupRowActions,
  sort: GroupSort,
  onSortChange: (sort: DataTableSort) => void,
  { say, t, locale }: GroupWords,
): ColumnDef<DepartureGroupListItem>[] {
  return [
    {
      id: "group",
      meta: { pin: "left" },
      header: sortableHeader(say("Group Info"), "groupName", sort, onSortChange),
      cell: ({ row }) => {
        const group = row.original;
        return (
          <div className={`${UI_STACK.xs} w-60 py-1`}>
            <span className={`${UI_TEXT.bodyStrong} group-hover:text-primary transition-all duration-300 tracking-tight truncate`}>
              {group.groupName}
            </span>
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <Badge
                variant="outline"
                className={`${UI_TEXT.micro} tabular-nums`}
              >
                {group.groupCode}
              </Badge>
              <span className="truncate" title={group.packageTemplateName}>
                {say(JOURNEY_TYPE_LABELS[group.journeyType])} · {group.packageTemplateName}
              </span>
            </div>
          </div>
        );
      },
    },
    {
      id: "blocker",
      meta: { mobile: "stack" },
      header: sortableHeader(say("Next Blocker"),
        "attention",
        sort,
        onSortChange,
      ),
      cell: ({ row }) => {
        const group = row.original;
        const action = group.primaryAction;
        if (action) {
          return (
            <div className={`${UI_STACK.xs} md:w-60 whitespace-normal`}>
              <Link
                href={departureBlockerHref(group.id, action)}
                className="flex items-start gap-1.5 text-xs font-medium text-foreground underline-offset-2 hover:underline focus-visible:underline"
                onClick={(event) => event.stopPropagation()}
                onKeyDown={(event) => event.stopPropagation()}
              >
                <CircleAlert className={cn("size-3.5 shrink-0", TONE_TEXT[action.severity === "CRITICAL" ? "danger" : "warning"])} />
                {say(action.message)}
              </Link>
              <span className={`${UI_TEXT.meta} ps-5`}>
                {[
                  say(blockerUrgencyLabel(action) ?? ""),
                  action.dueAt && formatDateTime(action.dueAt, locale),
                  action.owner,
                  (group.actionCount ?? 0) > 1 && t("more", { count: (group.actionCount ?? 0) - 1 }),
                ].filter(Boolean).join(" · ")}
              </span>
            </div>
          );
        }
        const blocker = group.primaryBlocker;
        const clear = blocker === "All clear";
        return (
          <span
            className={`text-xs flex items-center gap-1.5 max-w-55 truncate ${
              clear ? "text-muted-foreground" : "text-foreground"
            }`}
            title={blocker}
          >
            {clear ? (
              <CircleCheck
                className={cn("size-3.5 shrink-0", TONE_TEXT.success)}
              />
            ) : (
              <CircleAlert className="size-3.5 text-destructive shrink-0" />
            )}
            {say(blocker)}
          </span>
        );
      },
    },
    {
      id: "dates",
      header: sortableHeader(say("Travel Dates"),
        "departureDate",
        sort,
        onSortChange,
      ),
      cell: ({ row }) => {
        const group = row.original;
        const imminent =
          group.daysUntilDeparture >= 0 && group.daysUntilDeparture <= 14;
        return (
          <div className={UI_STACK.xs}>
            <span className="text-xs font-medium text-foreground flex items-center gap-1.5">
              <Calendar4 className={UI_ICON.smMuted} />
              {formatShortDate(group.departureDate, locale)} –{" "}
              {formatShortDate(group.returnDate, locale)}
            </span>
            <span
              className={
                imminent
                  ? cn("text-xs font-medium", TONE_TEXT.warning)
                  : "text-xs text-muted-foreground"
              }
            >
              {(group.daysUntilDeparture > 1 ? t("departsIn", { days: group.daysUntilDeparture }) : group.daysUntilDeparture < -1 ? t("departedAgo", { days: -group.daysUntilDeparture }) : say(departureCountdown(group.daysUntilDeparture)))}
            </span>
          </div>
        );
      },
    },
    {
      id: "capacity",
      header: sortableHeader(say("Capacity"), "occupancyRate", sort, onSortChange),
      cell: ({ row }) => {
        const group = row.original;
        const bookedPct =
          group.capacity === 0
            ? 0
            : Math.min(100, (group.bookedSeats / group.capacity) * 100);
        const heldPct =
          group.capacity === 0
            ? 0
            : Math.min(
                100 - bookedPct,
                (group.heldSeats / group.capacity) * 100,
              );
        return (
          <div className={`${UI_STACK.field} min-w-28`}>
            <span className={`${UI_TEXT.label} tabular-nums`}>
              {group.bookedSeats} / {group.capacity}
            </span>
            <div
              className="w-full bg-muted h-1 rounded-full overflow-hidden border border-muted-foreground/2 flex"
              role="progressbar"
              aria-valuenow={Math.round(bookedPct + heldPct)}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <div
                className="h-full bg-primary"
                style={{ width: `${bookedPct}%` }}
              />
              {heldPct > 0 && (
                <div
                  className="h-full bg-primary/40"
                  style={{ width: `${heldPct}%` }}
                />
              )}
            </div>
            <span className={UI_TEXT.caption}>
              {hasDeparted(group)
                ? say("Departed")
                : group.availableSeats === 0
                  ? say("Full")
                  : t("seatsLeft", { count: group.availableSeats })}
              {group.heldSeats > 0 ? ` · ${t("onHold", { count: group.heldSeats })}` : ""}
            </span>
          </div>
        );
      },
    },
    {
      id: "status",
      header: sortableHeader(say("Status"), "groupStatus", sort, onSortChange),
      cell: ({ row }) => {
        const group = row.original;
        return (
          <div className={`${UI_STACK.xs} items-start`}>
            {departureNotRecorded(group) ? (
              <DepartureNotRecordedBadge />
            ) : (
              <GroupStatusBadge value={group.groupStatus} />
            )}
            {!hasDeparted(group) && (
              <span className={UI_TEXT.meta}>
                {t("sales", { status: say(SALES_STATUS_LABELS[group.salesStatus]) })}
              </span>
            )}
          </div>
        );
      },
    },
    {
      id: "readiness",
      header: sortableHeader(say("Readiness"), "readinessScore", sort, onSortChange),
      cell: ({ row }) => {
        const group = row.original;
        return (
          <div className={`${UI_STACK.field} min-w-28`}>
            <div className={UI_ROW.default}>
              <span className="text-xs font-semibold text-foreground tabular-nums">
                {group.readinessScore}%
              </span>
              <ReadinessStatusBadge value={group.readinessStatus} />
            </div>
            <ProgressBar
              percent={group.readinessScore}
              tone={
                group.readinessStatus === "NOT_STARTED"
                  ? "neutral"
                  : readinessTone(group.readinessStatus)
              }
              className="h-1"
            />
          </div>
        );
      },
    },
    {
      id: "guide",
      header: header(say("Guide")),
      cell: ({ row }) => <PersonChip name={row.original.primaryGuideName} />,
    },
    actionsColumn(can, actions, say),
  ];
}

/** Small inline "open" affordance reused by empty states. */
export function OpenGroupLink({ onClick }: { onClick: () => void }) {
  return (
    <Button variant="link" size="sm" onClick={onClick}>
      Open group <ArrowRight className={UI_ICON.sm} />
    </Button>
  );
}
