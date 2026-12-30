"use client";

import { ToneBadge } from "@/components/ui/tone-badge";
import { FilterMenu } from "@/components/data-table/filter-menu";
import { useTableFilters } from "../../use-table-filters";
import { useMemo, useState } from "react";
import { BedDouble, BedSingle, Hotel, Percent } from "lucide-react";

import { useProgressRouter as useRouter } from "@/hooks/use-progress-router";
import type { ColumnDef } from "@tanstack/react-table";
import { DataTable } from "@/components/data-table/data-table";
import { header } from "@/components/data-table/sortable-header";
import SectionHeading from "@/components/shared/section-heading";
import { KpiCard } from "@/components/data-table/kpi-card";
import { formatDate } from "@/app/(main)/departure-groups/utils";
import type {
  AccommodationCity,
  CrossGroupRoomRow,
  RoomStatus,
} from "@/lib/data/operations/hotels-repository";
import type { Tone } from "@/lib/ui/tone";

import {
  clusterRoomsByHotelStay,
  filterRoomingClusters,
  summariseRoomingBoard,
  type RoomingBoardMode,
  type RoomingClusterWithGroupCount,
} from "../../rooming-board";
import { UI_ICON, UI_STACK, UI_TEXT } from "@/design-tokens";

const CITY_LABELS: Record<AccommodationCity, string> = {
  MAKKAH: "Makkah",
  MADINAH: "Madinah",
  MINA: "Mina",
  ARAFAT: "Arafat",
  OTHER: "Other",
};

const ROOM_STATUS_LABELS: Record<RoomStatus, string> = {
  AVAILABLE: "Available",
  PARTIAL: "Partial",
  COMPLETE: "Complete",
  BLOCKED: "Blocked",
};

const ROOM_STATUS_TONE: Record<RoomStatus, Tone> = {
  AVAILABLE: "neutral",
  PARTIAL: "warning",
  COMPLETE: "success",
  BLOCKED: "danger",
};

const MODE_OPTIONS: { value: Exclude<RoomingBoardMode, "ALL">; label: string }[] = [
  { value: "PARTIAL", label: "Partial rooms" },
  { value: "MULTI_GROUP", label: "Shared hotel (2+ groups)" },
];

type RoomRow = CrossGroupRoomRow & { stay: RoomingClusterWithGroupCount };

const COLUMNS: ColumnDef<RoomRow>[] = [
  {
    id: "hotel",
    header: header("Hotel"),
    cell: ({ row }) => {
      const { stay } = row.original;
      return (
        <div className={UI_STACK.xxs}>
          <span className={UI_TEXT.bodyStrong}>{stay.hotelName}</span>
          <span className={UI_TEXT.caption}>
            {CITY_LABELS[stay.city]} · {formatDate(stay.checkInDate)} – {formatDate(stay.checkOutDate)}
            {stay.groupCount > 1 && ` · ${stay.groupCount} groups`}
          </span>
        </div>
      );
    },
  },
  {
    id: "group",
    header: header("Group"),
    cell: ({ row }) => (
      <span className={UI_TEXT.body}>
        {row.original.groupName} <span className="text-muted-foreground">· {row.original.groupCode}</span>
      </span>
    ),
  },
  { id: "room", header: header("Room"), cell: ({ row }) => <span className={UI_TEXT.figure}>{row.original.roomNumber ?? "—"}</span> },
  { id: "type", header: header("Type"), cell: ({ row }) => <span className={UI_TEXT.body}>{row.original.roomType}</span> },
  {
    id: "occupancy",
    header: header("Occupancy"),
    cell: ({ row }) => (
      <span className={UI_TEXT.figure}>
        {row.original.assignedPilgrimCount} / {row.original.occupancyCapacity}
      </span>
    ),
  },
  {
    id: "status",
    header: header("Status"),
    cell: ({ row }) => (
      <ToneBadge tone={ROOM_STATUS_TONE[row.original.status]} label={ROOM_STATUS_LABELS[row.original.status]} />
    ),
  },
  { id: "notes", header: header("Notes"), cell: ({ row }) => <span className={UI_TEXT.meta}>{row.original.notes ?? "—"}</span> },
];

/**
 * Every room across every group's hotel stay, clustered by hotel and dates so
 * partially filled rooms in different groups can be spotted and consolidated.
 * Read-only: moving pilgrims between rooms is a per-group action on that
 * group's own Hotels tab, which each row links to.
 */
export default function RoomingBoardPanel({
  rooms,
}: {
  rooms: CrossGroupRoomRow[];
}) {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const { filters, setFilter, clearFilters } = useTableFilters("rooming-board", { mode: "PARTIAL" });
  const mode = filters.mode as RoomingBoardMode;

  const clusters = useMemo(() => clusterRoomsByHotelStay(rooms), [rooms]);
  // Rows stay grouped by hotel stay, so rooms that could be consolidated sit together.
  const rows = useMemo(
    () =>
      filterRoomingClusters(clusters, { search, mode }).flatMap((cluster) =>
        cluster.rooms.map((room) => ({ ...room, stay: cluster })),
      ),
    [clusters, search, mode],
  );
  const summary = useMemo(() => summariseRoomingBoard(rooms), [rooms]);

  return (
    <div className="flex flex-col gap-6">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <KpiCard icon={<BedDouble className={UI_ICON.mdMuted} />} title="Rooms" value={String(summary.rooms)} />
        <KpiCard icon={<BedSingle className={UI_ICON.mdMuted} />} title="Partial rooms" value={String(summary.partialRooms)} />
        <KpiCard icon={<Percent className={UI_ICON.mdMuted} />} title="Occupancy" value={`${summary.occupancyPercent}%`} />
        <KpiCard icon={<Hotel className={UI_ICON.mdMuted} />} title="Hotel clusters" value={String(summary.clusters)} />
      </div>

      <DataTable
        heading={<SectionHeading title="Rooming Board" />}
        columns={COLUMNS}
        data={rows}
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search hotel…"
        toolbar={
          <FilterMenu
            groups={[
              { key: "mode", label: "Rooms", value: filters.mode, options: MODE_OPTIONS },
            ]}
            onChange={(key, value) => setFilter(key, value)}
            onClear={clearFilters}
          />
        }
        resetPageToken={`${mode}-${search}`}
        emptyMessage="Nothing to show. Try a different filter or search."
        onRowClick={(room) => router.push(`/departure-groups/${room.departureGroupId}?tab=hotels`)}
      />
    </div>
  );
}
