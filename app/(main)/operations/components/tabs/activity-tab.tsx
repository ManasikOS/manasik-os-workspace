"use client";

import Link from "next/link";
import React, { useCallback, useDeferredValue, useEffect, useState } from "react";

import { FilterSelect } from "@/components/data-table/filter-select";
import { Button } from "@/components/ui/button";
import { ActorChip } from "@/components/ui/copilot-mark";
import { Input } from "@/components/ui/input";
import { EmptyState, ToneBadge } from "@/components/ui/tone-badge";
import type { ActivityEntry, ActivityPage } from "@/lib/data/operations/operations-insights-repository";

import { loadOperationsActivityAction } from "../../activity-actions";
import { ALL } from "../../types";
import { formatDateTime } from "../../utils";

const PAGE_SIZE = 50;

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
    }, 250);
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
      <div role="alert" className="flex flex-col items-center gap-2">
        <EmptyState title="Activity is unavailable" description={error} />
        <Button variant="outline_without_border" size="sm" onClick={() => setAttempt((n) => n + 1)}>
          Retry
        </Button>
      </div>
    );
  }
  if (!data) return <p className="text-sm text-muted-foreground">Loading activity…</p>;

  const pages = Math.max(1, Math.ceil(data.total / PAGE_SIZE));

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <Input
          className="w-full sm:w-64"
          placeholder="Search all activity…"
          value={searchInput}
          onChange={(e) => filterBy(() => setSearchInput(e.target.value))}
        />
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

      {data.proposals.length > 0 && (
        <div className="rounded-md bg-card/60 border border-muted/50 p-4 flex flex-col gap-2">
          {data.proposals.map((p) => (
            <Link key={p.id} href={`/departure-groups/${p.groupId}?tab=agent`} className="flex flex-wrap items-center gap-2 text-sm">
              <ToneBadge
                tone={p.status === "FAILED" ? "danger" : "warning"}
                label={p.status === "FAILED" ? "Failed" : "Awaiting approval"}
              />
              <span className="text-foreground">{p.title}</span>
              <span className="text-[11px] text-muted-foreground">{p.groupName}</span>
            </Link>
          ))}
        </div>
      )}

      {data.entries.length === 0 ? (
        <EmptyState title="No activity found" description="Nothing matches this filter." />
      ) : (
        <div className="rounded-md bg-card/60 dark:bg-gray-950/10 border border-muted/50 backdrop-blur-lg shadow-lg p-4 flex flex-col gap-4">
          {data.entries.map((a) => (
            <div key={a.id} className="flex flex-wrap items-start gap-3 border-b border-border/20 pb-3 last:border-0 last:pb-0">
              <span className="text-xs text-muted-foreground tabular-nums shrink-0 w-36">{formatDateTime(a.createdAt)}</span>
              <div className="min-w-0 flex-1">
                <p className="text-sm text-foreground">
                  <ActorChip name={a.actorName} inline /> {a.message}
                </p>
                <p className="text-[11px] text-muted-foreground">{a.groupName}</p>
              </div>
              {/* The trail only records changes that were saved. */}
              <ToneBadge tone="success" label="Succeeded" />
              <Button variant="ghost" size="sm" render={<Link href={recordHref(a)} />}>
                Open record
              </Button>
            </div>
          ))}
        </div>
      )}

      <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
        <span>
          Page {page + 1} of {pages} · {data.total} event(s)
        </span>
        <div className="flex gap-2">
          <Button variant="outline_without_border" size="sm" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>
            Previous
          </Button>
          <Button variant="outline_without_border" size="sm" disabled={page + 1 >= pages} onClick={() => setPage((p) => p + 1)}>
            Next
          </Button>
        </div>
      </div>
    </div>
  );
};

export default ActivityTab;
