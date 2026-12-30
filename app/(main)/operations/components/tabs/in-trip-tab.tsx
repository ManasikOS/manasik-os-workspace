"use client";

import { FilterMenu } from "@/components/data-table/filter-menu";
import { useTableFilters } from "../../use-table-filters";
import type { ColumnDef } from "@tanstack/react-table";
import Link from "next/link";
import { useState } from "react";

import { DataTable } from "@/components/data-table/data-table";
import { header } from "@/components/data-table/sortable-header";
import SectionHeading from "@/components/shared/section-heading";
import { Button } from "@/components/ui/button";
import { EmptyState, ToneBadge } from "@/components/ui/tone-badge";
import { UI_STACK, UI_TEXT } from "@/design-tokens";
import type { InTripGroup } from "@/lib/data/operations/operations-insights-repository";
import type { Tone } from "@/lib/ui/tone";

import { useOperations } from "../../operations-store";
import { formatDate, formatDateTime } from "../../utils";

const CHECKIN: Record<string, { label: string; tone: Tone }> = {
  ALL_CLEAR: { label: "All clear", tone: "success" },
  DELAY: { label: "Delay", tone: "warning" },
  ISSUE: { label: "Issue", tone: "danger" },
  EMERGENCY: { label: "Emergency", tone: "danger" },
};

const ITINERARY: Record<string, { label: string; tone: Tone }> = {
  PUBLISHED: { label: "Itinerary published", tone: "success" },
  DRAFT: { label: "Itinerary still draft", tone: "warning" },
  MISSING: { label: "No itinerary", tone: "danger" },
};

const WRAP = `${UI_STACK.xxs} min-w-40 max-w-64 whitespace-normal`;

const COLUMNS: ColumnDef<InTripGroup>[] = [
  {
    id: "group",
    header: header("Group"),
    cell: ({ row }) => (
      <div className={UI_STACK.xxs}>
        <span className={UI_TEXT.bodyStrong}>{row.original.groupName}</span>
        <span className={UI_TEXT.caption}>Returns {formatDate(row.original.returnDate)}</span>
      </div>
    ),
  },
  {
    id: "itinerary",
    header: header("Itinerary"),
    cell: ({ row }) => {
      const itinerary = ITINERARY[row.original.itineraryStatus];
      return <ToneBadge tone={itinerary.tone} label={itinerary.label} />;
    },
  },
  {
    id: "checkin",
    header: header("Latest check-in"),
    cell: ({ row }) => {
      const latest = row.original.latestCheckin;
      if (!latest) return <span className={UI_TEXT.meta}>No check-in yet.</span>;
      const checkin = CHECKIN[latest.status];
      return (
        <div className={WRAP}>
          {checkin && <ToneBadge tone={checkin.tone} label={checkin.label} />}
          <span className={UI_TEXT.meta}>
            {latest.staffName} · {formatDateTime(latest.createdAt)}
            {latest.note && ` · ${latest.note}`}
          </span>
        </div>
      );
    },
  },
  {
    id: "briefings",
    header: header("Guide briefings"),
    cell: ({ row }) => {
      const { total, unacknowledged } = row.original.briefings;
      if (total === 0) return <span className={UI_TEXT.meta}>None sent</span>;
      if (unacknowledged.length === 0) return <span className={UI_TEXT.meta}>All {total} acknowledged</span>;
      return (
        <div className={WRAP}>
          {unacknowledged.map((b, index) => (
            <Link key={`${b.staffId}-${index}`} href={`/guides-field-team/${b.staffId}`} className={`${UI_TEXT.meta} hover:underline`}>
              {b.staffName} has not acknowledged “{b.title}”
            </Link>
          ))}
        </div>
      );
    },
  },
  {
    id: "handovers",
    header: header("Pending handovers"),
    cell: ({ row }) => {
      if (row.original.pendingHandovers.length === 0) return <span className={UI_TEXT.meta}>—</span>;
      return (
        <div className={WRAP}>
          {row.original.pendingHandovers.map((h, index) => (
            <Link key={`${h.staffId}-${index}`} href={`/guides-field-team/${h.staffId}`} className={`${UI_TEXT.meta} hover:underline`}>
              Waiting for {h.staffName} since {formatDateTime(h.createdAt)}
            </Link>
          ))}
        </div>
      );
    },
  },
  {
    id: "actions",
    meta: { pin: "right" },
    header: header(""),
    cell: ({ row }) => (
      <Button variant="ghost" size="sm" render={<Link href={`/itinerary-services/${row.original.groupId}`} />}>
        Attendance &amp; vouchers
      </Button>
    ),
  },
];

/** Groups that are travelling now: guide acknowledgements, handovers, check-ins and itinerary. */
export default function InTripTab() {
  const { inTrip } = useOperations();
  const [search, setSearch] = useState("");
  const { filters, setFilter, clearFilters } = useTableFilters("in-trip", { itinerary: "ALL", checkin: "ALL" });

  if (!inTrip) return <EmptyState title="Trips are unavailable" description="Refresh to try again." />;

  const rows = inTrip.filter(
    (trip) =>
      (filters.itinerary === "ALL" || trip.itineraryStatus === filters.itinerary) &&
      (filters.checkin === "ALL" || (trip.latestCheckin?.status ?? "NONE") === filters.checkin) &&
      trip.groupName.toLowerCase().includes(search.trim().toLowerCase()),
  );

  return (
    <DataTable
      heading={<SectionHeading title="Groups In Trip" />}
      columns={COLUMNS}
      data={rows}
      search={search}
      onSearchChange={setSearch}
      searchPlaceholder="Search group…"
      toolbar={
        <FilterMenu
          groups={[
            { key: "itinerary", label: "Itinerary", value: filters.itinerary, options: Object.entries(ITINERARY).map(([value, { label }]) => ({ value, label })) },
            { key: "checkin", label: "Latest check-in", value: filters.checkin, options: [...Object.entries(CHECKIN).map(([value, { label }]) => ({ value, label })), { value: "NONE", label: "No check-in" }] },
          ]}
          onChange={(key, value) => setFilter(key, value)}
          onClear={clearFilters}
        />
      }
      resetPageToken={`${search}-${JSON.stringify(filters)}`}
      emptyMessage={inTrip.length ? "No trips match." : "No trips under way."}
    />
  );
}
