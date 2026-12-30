"use client";

import Link from "next/link";
import React, { useCallback, useDeferredValue, useEffect, useState } from "react";

import { FilterSelect } from "@/components/data-table/filter-select";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { UI_ROW, UI_STACK, UI_TEXT } from "@/design-tokens";
import { ActorChip } from "@/components/ui/copilot-mark";
import { Input } from "@/components/ui/input";
import { EmptyState } from "@/components/ui/tone-badge";
import type { ActivityEntry, ActivityPage } from "@/lib/data/operations/operations-insights-repository";

import { loadOperationsActivityAction } from "../../activity-actions";
import { ALL } from "../../types";
import { formatDateTime } from "../../utils";
import StatusDot from "../status-dot";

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

  const pages = Math.max(1, Math.ceil(data.total / PAGE_SIZE));

  return (
    <div className={UI_STACK.card}>
      <div className={UI_ROW.actions}>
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

      {data.entries.length === 0 ? (
        <EmptyState title="No activity found" description="Nothing matches this filter." />
      ) : (
        <Card className="gap-0 divide-y divide-border/40">
          {data.entries.map((a) => (
            <div key={a.id} className="flex flex-wrap items-start gap-3 py-2.5 first:pt-0 last:pb-0">
              <span className={`${UI_TEXT.numberMuted} shrink-0 w-36`}>{formatDateTime(a.createdAt)}</span>
              <div className="min-w-0 flex-1">
                <p className={UI_TEXT.body}>
                  <ActorChip name={a.actorName} inline /> {a.message}
                </p>
                <p className={UI_TEXT.caption}>{a.groupName}</p>
              </div>
              {/* The trail only records changes that were saved. */}
              <StatusDot tone="success" label="Succeeded" />
              <Button variant="ghost" size="sm" render={<Link href={recordHref(a)} />}>
                Open record
              </Button>
            </div>
          ))}
        </Card>
      )}

      <div className={`${UI_TEXT.meta} ${UI_ROW.default} justify-between`}>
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
