"use client";

import Link from "next/link";
import React, { useCallback, useDeferredValue, useEffect, useState } from "react";

import type { ColumnDef } from "@tanstack/react-table";
import { DataTable } from "@/components/data-table/data-table";
import { header } from "@/components/data-table/sortable-header";
import SectionHeading from "@/components/shared/section-heading";
import { FilterSelect } from "@/components/data-table/filter-select";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { UI_ROW, UI_STACK, UI_TEXT } from "@/design-tokens";
import { ActorChip } from "@/components/ui/copilot-mark";
import { EmptyState } from "@/components/ui/tone-badge";
import type { ActivityEntry, ActivityPage } from "@/lib/data/operations/operations-insights-repository";

import { loadOperationsActivityAction } from "../../activity-actions";
import { ALL } from "../../types";
import { formatDateTime } from "../../utils";
import StatusDot from "../status-dot";

const PAGE_SIZE = 50;

const COLUMNS: ColumnDef<ActivityEntry>[] = [
  {
    id: "activity",
    header: header("Activity"),
    cell: ({ row }) => (
      <div className={`${UI_STACK.xxs} min-w-72 max-w-xl whitespace-normal`}>
        <span className={UI_TEXT.body}>{row.original.message}</span>
        <span className={UI_TEXT.caption}>{row.original.groupName}</span>
      </div>
    ),
  },
  {
    id: "actor",
    header: header("Staff"),
    cell: ({ row }) => <ActorChip name={row.original.actorName} inline />,
  },
  {
    id: "when",
    header: header("When"),
    cell: ({ row }) => <span className={UI_TEXT.numberMuted}>{formatDateTime(row.original.createdAt)}</span>,
  },
  {
    id: "actions",
    header: header(""),
    cell: ({ row }) => (
      <Button variant="ghost" size="sm" render={<Link href={recordHref(row.original)} />}>
        Open record
      </Button>
    ),
  },
];

const GROUP_TAB: Record<string, string> = {
  FLIGHT: "flights",
  ACCOMMODATION: "hotels",
  ROOM: "hotels",
  TRANSPORT: "transport",
  PILGRIM: "pilgrims",
  BOOKING: "pilgrims",
  PAYMENT: "payments",
  READINESS_ITEM: "readiness",
  TASK: "readiness",
  DOCUMENT: "documents",
  VISA: "documents",
};

function recordHref(entry: ActivityEntry): string {
  if (entry.entityType === "BOOKING" && entry.entityId) return `/bookings/${entry.entityId}`;
  if (entry.entityType === "TASK") return "/operations?tab=tasks";
  return `/departure-groups/${entry.groupId}?tab=${GROUP_TAB[entry.entityType] ?? "overview"}`;
}

/** The whole activity trail, filtered and paged on the server. */
const ActivityTab = () => {
  const [groupId, setGroupId] = useState(ALL);
  const [actorName, setActorName] = useState(ALL);
  const [highImpactOnly, setHighImpactOnly] = useState(true);
  const [searchInput, setSearchInput] = useState("");
  const search = useDeferredValue(searchInput);
  const [page, setPage] = useState(0);
  const [attempt, setAttempt] = useState(0);
  const [data, setData] = useState<ActivityPage | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let current = true;
    const timer = setTimeout(async () => {
      const result = await loadOperationsActivityAction({
        groupId: groupId === ALL ? null : groupId,
        actorName: actorName === ALL ? null : actorName,
        search,
        highImpactOnly,
        page,
      });
      if (!current) return;
      if (result.ok) setData(result.page);
      setError(result.ok ? null : result.error);
      // Debounce typing only: opening the tab should not wait.
    }, search ? 250 : 0);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [groupId, actorName, search, highImpactOnly, page, attempt]);

  const filterBy = useCallback((apply: () => void) => {
    apply();
    setPage(0);
  }, []);

  if (error) {
    return (
      <div role="alert" className={`${UI_STACK.sm} items-center`}>
        <EmptyState title="Activity is unavailable" description={error} />
        <Button variant="outline_without_border" size="sm" onClick={() => setAttempt((n) => n + 1)}>
          Retry
        </Button>
      </div>
    );
  }
  if (!data) return <p className={UI_TEXT.bodyMuted}>Loading activity…</p>;

  return (
    <div className={UI_STACK.card}>
      {data.proposals.length > 0 && (
        <Card className="gap-2">
          {data.proposals.map((p) => (
            <Link key={p.id} href={`/departure-groups/${p.groupId}?tab=agent`} className={`${UI_ROW.actions} text-sm`}>
              <StatusDot
                tone={p.status === "FAILED" ? "danger" : "warning"}
                label={p.status === "FAILED" ? "Failed" : "Awaiting approval"}
              />
              <span className="text-foreground">{p.title}</span>
              <span className={UI_TEXT.caption}>{p.groupName}</span>
            </Link>
          ))}
        </Card>
      )}

      <DataTable
        heading={<SectionHeading title="Activity" />}
        columns={COLUMNS}
        data={data.entries}
        search={searchInput}
        onSearchChange={(value) => filterBy(() => setSearchInput(value))}
        searchPlaceholder="Search all activity…"
        emptyMessage="No activity matches this filter."
        serverPagination={{ pageIndex: page, pageSize: PAGE_SIZE, totalRows: data.total, onPageChange: setPage }}
        toolbar={
          <div className={UI_ROW.actions}>
            <FilterSelect
              label="Group"
              value={groupId}
              options={data.groups.map((g) => ({ value: g.id, label: g.name }))}
              onChange={(value) => filterBy(() => setGroupId(value))}
            />
            <FilterSelect
              label="Staff Owner"
              value={actorName}
              options={data.actors.map((name) => ({ value: name, label: name }))}
              onChange={(value) => filterBy(() => setActorName(value))}
            />
            <Button
              variant={highImpactOnly ? "secondary" : "outline_without_border"}
              size="sm"
              onClick={() => filterBy(() => setHighImpactOnly((v) => !v))}
            >
              {highImpactOnly ? "Showing high-impact only" : "Showing everything"}
            </Button>
          </div>
        }
      />
    </div>
  );
};

export default ActivityTab;
