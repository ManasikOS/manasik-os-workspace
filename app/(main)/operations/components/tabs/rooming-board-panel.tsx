"use client";

import { useMemo, useState } from "react";
import { BedDouble, BedSingle, Hotel, Percent } from "lucide-react";

import { useProgressRouter as useRouter } from "@/hooks/use-progress-router";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import SearchInput from "@/components/ui/search-input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { KpiCard } from "@/components/data-table/kpi-card";
import { EmptyState } from "@/app/(main)/departure-groups/components/status-badges";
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
} from "../../rooming-board";
import { UI_ICON, UI_ROW, UI_STACK, UI_TABLE, UI_TEXT } from "@/design-tokens";
import StatusDot from "../status-dot";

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

const MODE_LABELS: Record<RoomingBoardMode, string> = {
  PARTIAL: "Partial rooms",
  MULTI_GROUP: "Shared hotel (2+ groups)",
  ALL: "All",
};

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
  const [mode, setMode] = useState<RoomingBoardMode>("PARTIAL");

  const clusters = useMemo(() => clusterRoomsByHotelStay(rooms), [rooms]);
  const visibleClusters = useMemo(
    () => filterRoomingClusters(clusters, { search, mode }),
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

      <div className={UI_ROW.actions}>
        <SearchInput
          value={search}
          onChange={setSearch}
          placeholder="Search hotel…"
        />
        <div className="flex flex-wrap gap-1.5">
          {(["PARTIAL", "MULTI_GROUP", "ALL"] as const).map((key) => (
            <Badge
              key={key}
              variant={mode === key ? "default" : "secondary"}
              className="cursor-pointer"
              onClick={() => setMode(key)}
            >
              {MODE_LABELS[key]}
            </Badge>
          ))}
        </div>
      </div>

      {visibleClusters.length === 0 ? (
        <EmptyState
          icon={<BedDouble className="size-8" />}
          title="Nothing to show"
          description="Try a different filter or search."
        />
      ) : (
        <div className={UI_STACK.card}>
          {visibleClusters.map((cluster) => (
            <Card
              key={cluster.key}
              className="p-0 overflow-x-auto no-scrollbar"
            >
              <div className={`${UI_ROW.between} px-4 py-3 border-b border-border/20`}>
                <div>
                  <p className={UI_TEXT.bodyStrong}>
                    {cluster.hotelName}
                  </p>
                  <p className={UI_TEXT.caption}>
                    {CITY_LABELS[cluster.city]} ·{" "}
                    {formatDate(cluster.checkInDate)} –{" "}
                    {formatDate(cluster.checkOutDate)}
                    {cluster.groupCount > 1 &&
                      ` · ${cluster.groupCount} groups`}
                  </p>
                </div>
              </div>
              <Table>
                <TableHeader>
                  <TableRow className={UI_TABLE.headerRow}>
                    {[
                      "Group",
                      "Room",
                      "Type",
                      "Occupancy",
                      "Status",
                      "Notes",
                    ].map((label) => (
                      <TableHead
                        key={label}
                        className={UI_TABLE.headCompact}
                      >
                        {label}
                      </TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody className={UI_TABLE.body}>
                  {cluster.rooms.map((room) => (
                    <TableRow
                      key={room.id}
                      className="hover:bg-muted/40 cursor-pointer"
                      onClick={() =>
                        router.push(
                          `/departure-groups/${room.departureGroupId}?tab=hotels`,
                        )
                      }
                    >
                      <TableCell className={`${UI_TABLE.cell} text-xs text-foreground`}>
                        {room.groupName}{" "}
                        <span className="text-muted-foreground">
                          · {room.groupCode}
                        </span>
                      </TableCell>
                      <TableCell className={`${UI_TABLE.cell} ${UI_TEXT.number}`}>
                        {room.roomNumber ?? "—"}
                      </TableCell>
                      <TableCell className={`${UI_TABLE.cell} text-xs text-foreground`}>
                        {room.roomType}
                      </TableCell>
                      <TableCell className={`${UI_TABLE.cell} ${UI_TEXT.number}`}>
                        {room.assignedPilgrimCount} / {room.occupancyCapacity}
                      </TableCell>
                      <TableCell className={UI_TABLE.cell}>
                        <StatusDot
                          tone={ROOM_STATUS_TONE[room.status]}
                          label={ROOM_STATUS_LABELS[room.status]}
                        />
                      </TableCell>
                      <TableCell className={`${UI_TABLE.cell} ${UI_TEXT.meta}`}>
                        {room.notes ?? "—"}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
