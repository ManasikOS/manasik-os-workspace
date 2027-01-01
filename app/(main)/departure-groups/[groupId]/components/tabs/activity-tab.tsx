"use client";

import { useDataLabel } from "@/lib/i18n/use-data-label";
import SectionHeading from "@/components/shared/section-heading";
import {
  Tabs,
  TabsList,
  TabsTrigger,
} from "@/components/animate-ui/components/animate/tabs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import {
  Armchair,
  BedDouble,
  Bot,
  Bus,
  CalendarCheck,
  CheckSquare,
  FileText,
  History,
  Plane,
  UserRound,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import React, { useMemo, useState } from "react";

import { loadMoreGroupActivityAction } from "../../../actions";
import { EmptyState } from "../../../components/status-badges";
import type {
  ActivityEntityType,
  GroupActivityLog,
} from "../../../types";
import { formatLedgerAmount, relativeTimestamp } from "../../../utils";
import { TONE_CLASS } from "@/lib/ui/tone";
import { UI_ICON, UI_STACK, UI_TEXT } from "@/design-tokens";

interface ActivityTabProps {
  departureGroupId: string;
  activity: GroupActivityLog[];
  /** The group's currency, for the amounts an entry carries. */
  currency: string;
}

/**
 * How many rows `getDepartureGroupDetail()` hydrates up front
 * (`activityLimit: 200` in lib/data/departure-groups/departure-groups.ts). A first page
 * shorter than this means the group's whole history already fits, so
 * "Load more" has nothing further to fetch.
 */
const INITIAL_PAGE_SIZE = 200;

const FILTERS = ["All activity", "High impact", "System"] as const;
type Filter = (typeof FILTERS)[number];

const ENTITY_ICONS: Partial<Record<ActivityEntityType, LucideIcon>> = {
  GROUP: Users,
  FLIGHT: Plane,
  ACCOMMODATION: BedDouble,
  ROOM: Armchair,
  TRANSPORT: Bus,
  BOOKING: CalendarCheck,
  PILGRIM: UserRound,
  PAYMENT: Wallet,
  CHARGE: Wallet,
  TASK: CheckSquare,
  READINESS_ITEM: CheckSquare,
  DOCUMENT: FileText,
  VISA: FileText,
};

/**
 * What is worth a flag in this feed: something was undone, refused or ran out.
 * The stored high-impact mark covers every new booking and payment too, which
 * flags almost every row and so picks out nothing.
 */
const EXCEPTIONAL_ACTION =
  /CANCELLED|REFUND|REVERSED|REJECTED|OVERDUE|EXPIRED|ERASED|VOIDED/;
const isExceptional = (entry: GroupActivityLog) =>
  EXCEPTIONAL_ACTION.test(entry.actionType);

/** Shown as the row's code, so not repeated among its details. */
const CODE_KEYS = ["booking_reference", "pnr"];
const MONEY_KEY = /amount|paid|price|balance|cost|value|fare/;

function codeOf(entry: GroupActivityLog): string | null {
  for (const key of CODE_KEYS) {
    const value = entry.afterValue?.[key] ?? entry.beforeValue?.[key];
    if (typeof value === "string" && value) return value;
  }
  return null;
}

/** The before/after delta as "label: x → y" lines, for the expandable detail. */
function describeChanges(entry: GroupActivityLog, currency: string): string[] {
  const keys = new Set([
    ...Object.keys(entry.beforeValue ?? {}),
    ...Object.keys(entry.afterValue ?? {}),
  ]);
  const show = (key: string, value: unknown) => {
    if (value === null || value === "") return "—";
    if (typeof value === "number" && MONEY_KEY.test(key)) {
      return formatLedgerAmount(value, currency);
    }
    if (Array.isArray(value)) return value.join(", ");
    if (typeof value === "object") return JSON.stringify(value);
    return String(value);
  };

  const lines: string[] = [];
  for (const key of keys) {
    if (CODE_KEYS.includes(key)) continue;
    const before = entry.beforeValue?.[key];
    const after = entry.afterValue?.[key];
    if (before === undefined && after === undefined) continue;
    const label = key.replace(/_/g, " ");
    if (before === undefined) lines.push(`${label}: ${show(key, after)}`);
    else if (after === undefined) {
      lines.push(`${label}: was ${show(key, before)}`);
    } else {
      lines.push(`${label}: ${show(key, before)} → ${show(key, after)}`);
    }
  }
  return lines;
}

/** "amina@agency.lk" reads as "amina"; the full address stays on hover. */
const shortActor = (name: string) => name.split("@")[0];

const ActivityTab = ({
  departureGroupId,
  activity: initialActivity,
  currency,
}: ActivityTabProps) => {
  const say = useDataLabel();
  const [filter, setFilter] = useState<Filter>("All activity");
  const [activity, setActivity] = useState(initialActivity);
  const [hasMore, setHasMore] = useState(
    initialActivity.length >= INITIAL_PAGE_SIZE,
  );
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [loadMoreError, setLoadMoreError] = useState<string | null>(null);

  const rows = useMemo(() => {
    if (filter === "High impact") {
      return activity.filter(isExceptional);
    }
    if (filter === "System") {
      return activity.filter((entry) => entry.isSystem);
    }
    return activity;
  }, [activity, filter]);

  const handleLoadMore = async () => {
    const oldest = activity[activity.length - 1];
    if (!oldest) return;

    setIsLoadingMore(true);
    setLoadMoreError(null);
    const result = await loadMoreGroupActivityAction({
      departureGroupId,
      before: oldest.createdAt,
    });
    setIsLoadingMore(false);

    if (!result.ok) {
      setLoadMoreError(result.error);
      return;
    }
    setActivity((prev) => [...prev, ...result.activity]);
    setHasMore(result.activity.length >= 100);
  };

  return (
    <Card className="gap-4">
      <SectionHeading title={say("Activity")} />

      {/* A row of its own: the tab list measures its parent to decide what
          fits, and inside the heading's shrink-to-fit slot that never settles. */}
      <div className="max-w-full">
        <Tabs
          value={filter}
          onValueChange={(next) => setFilter(next as Filter)}
        >
          <TabsList
            aria-label={say("Filter group activity")}
            // Bare pills: the card is already the frame.
            className="bg-transparent! dark:bg-transparent! border-none! shadow-none! p-0!"
          >
            {FILTERS.map((entry) => (
              <TabsTrigger key={entry} value={entry}>
                {entry}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
      </div>

      {rows.length === 0 ? (
        <EmptyState title={say("No activity recorded for this filter")} />
      ) : (
        <div className="flex flex-col">
          {rows.map((entry, index) => {
            const Icon = entry.isSystem
              ? Bot
              : (ENTITY_ICONS[entry.entityType] ?? History);
            const code = codeOf(entry);
            const changes = describeChanges(entry, currency);
            const paid = entry.afterValue?.amount_paid;
            return (
              <div key={entry.id} className="flex gap-3">
                {/* Timeline rail */}
                <div className="flex flex-col items-center">
                  <div className="flex size-7 shrink-0 items-center justify-center text-muted-foreground">
                    <Icon className={UI_ICON.md} aria-hidden="true" />
                  </div>
                  {index < rows.length - 1 && (
                    <div className="my-1 w-px flex-1 bg-border" />
                  )}
                </div>

                <div className="min-w-0 flex-1 pb-5">
                  <div className={`${UI_TEXT.caption} flex flex-wrap items-center gap-x-2 gap-y-1`}>
                    <span className="font-medium" title={entry.actorName}>
                      {entry.isSystem ? say("System") : shortActor(entry.actorName)}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">
                      {relativeTimestamp(entry.createdAt)}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="uppercase tracking-wide">
                      {entry.entityType.replace(/_/g, " ")}
                    </span>
                    {isExceptional(entry) && (
                      <Badge
                        className={cn(
                          TONE_CLASS.warning,
                          "rounded-sm border-none text-xs",
                        )}
                      >
                        {say("High impact")}
                      </Badge>
                    )}
                    {code && (
                      <span className="ml-auto font-mono tabular-nums">
                        {code}
                      </span>
                    )}
                  </div>
                  <p className={`${UI_TEXT.body} mt-1`}>
                    {entry.message}
                    {/* A payment's own message already states its amount. */}
                    {entry.actionType === "BOOKING_CREATED" &&
                      typeof paid === "number" &&
                      paid > 0 && (
                        <span className="tabular-nums text-muted-foreground">
                          {" "}
                          {formatLedgerAmount(paid, currency)}{" "}{say("paid.")}
                        </span>
                      )}
                  </p>
                  {changes.length > 0 && (
                    <details className={`${UI_TEXT.caption} mt-1`}>
                      <summary className="w-fit cursor-pointer select-none hover:text-foreground">
                        {say("Details")}
                      </summary>
                      <ul className="mt-1 tabular-nums">
                        {changes.map((line) => (
                          <li key={line}>{line}</li>
                        ))}
                      </ul>
                    </details>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {hasMore && (
        <div className={`${UI_STACK.sm} items-center pt-1`}>
          <Button
            variant="outline"
            size="sm"
            onClick={handleLoadMore}
            disabled={isLoadingMore}
          >
            {isLoadingMore ? say("Loading…") : say("Load more")}
          </Button>
          {loadMoreError && (
            <p className={UI_TEXT.errorCaption}>{loadMoreError}</p>
          )}
        </div>
      )}
    </Card>
  );
};

export default ActivityTab;
