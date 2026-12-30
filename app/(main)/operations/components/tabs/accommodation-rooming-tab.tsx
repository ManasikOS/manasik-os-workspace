"use client";

import type { ColumnDef } from "@tanstack/react-table";
import { useProgressRouter as useRouter } from "@/hooks/use-progress-router";
import React, {
  useDeferredValue,
  useMemo,
  useState,
  useTransition,
} from "react";

import { DataTable } from "@/components/data-table/data-table";
import {
  Tabs,
  TabsList,
  TabsTrigger,
} from "@/components/animate-ui/components/animate/tabs";
import { Button } from "@/components/ui/button";
import { header } from "@/components/data-table/sortable-header";
import SectionHeading from "@/components/shared/section-heading";
import { toast } from "@/components/ui/toast";

import { supplierStatusTone } from "@/lib/data/operations/operations";

import { autoAssignRoomsAction } from "../../actions";
import RoomingBoardPanel from "./rooming-board-panel";
import RoomAssignmentOutcomeDialog from "../room-assignment-outcome-dialog";
import {
  operationsWorkspaceHref,
  type OperationsWorkspaceView,
} from "../../operations-workspace-navigation";
import { useOperations } from "../../operations-store";
import type { OperationsAccommodationItem } from "../../types";
import {
  SUPPLIER_STATUS_LABELS,
  daysRemainingLabel,
  formatDate,
} from "../../utils";
import StatusDot from "../status-dot";
import { UI_ROW, UI_STACK, UI_TEXT } from "@/design-tokens";

/**
 * Combines hotel confirmation and room allocation risk. The detailed rooming
 * board — assign a specific pilgrim to a specific room — stays on the
 * Departure Group's Hotels & Rooms tab; this is the cross-group summary.
 */
const AccommodationRoomingTab = ({
  view,
}: {
  view: OperationsWorkspaceView | null;
}) => {
  const router = useRouter();
  const { snapshot, can, roomingBoardRooms } = useOperations();
  const [isPending, startTransition] = useTransition();
  const [searchInput, setSearchInput] = useState("");
  const [outcome, setOutcome] = useState<{ hotel: string; assigned: string[]; skipped: { name: string; reason: string }[] } | null>(null);
  const search = useDeferredValue(searchInput);

  const filtered = useMemo(() => {
    if (!search.trim()) return snapshot.accommodations;
    const q = search.trim().toLowerCase();
    return snapshot.accommodations.filter(
      (a) =>
        a.groupName.toLowerCase().includes(q) ||
        a.hotelName.toLowerCase().includes(q) ||
        (a.supplierName ?? "").toLowerCase().includes(q),
    );
  }, [snapshot.accommodations, search]);

  const sorted = useMemo(
    () =>
      [...filtered].sort((a, b) => a.daysUntilDeparture - b.daysUntilDeparture),
    [filtered],
  );

  const autoAssign = (groupId: string, accommodationId: string) => {
    const hotel = snapshot.accommodations.find((a) => a.id === accommodationId)?.hotelName ?? "this hotel";
    startTransition(async () => {
      const result = await autoAssignRoomsAction(groupId, accommodationId);
      if (!result.ok) {
        toast.add({
          title: "Could not auto-assign rooms",
          description: result.error,
        });
        return;
      }
      setOutcome({ hotel, assigned: result.assigned ?? [], skipped: result.skipped ?? [] });
    });
  };

  const columns: ColumnDef<OperationsAccommodationItem>[] = [
    {
      id: "group",
      header: header("Group"),
      cell: ({ row }) => (
        <div className={UI_STACK.xxs}>
          <span className={UI_TEXT.bodyStrong}>
            {row.original.groupName}
          </span>
          <span className={UI_TEXT.caption}>
            {daysRemainingLabel(row.original.daysUntilDeparture)}
          </span>
        </div>
      ),
    },
    {
      id: "city",
      header: header("City"),
      cell: ({ row }) => (
        <span className={UI_TEXT.body}>
          {row.original.city.charAt(0) +
            row.original.city.slice(1).toLowerCase()}
        </span>
      ),
    },
    {
      id: "hotel",
      header: header("Hotel"),
      cell: ({ row }) => (
        <div className={UI_STACK.xxs}>
          <span className={UI_TEXT.body}>
            {row.original.hotelName}
          </span>
          <span className={UI_TEXT.caption}>
            {row.original.supplierName ?? "No supplier recorded"}
          </span>
        </div>
      ),
    },
    {
      id: "dates",
      header: header("Check-in / Check-out"),
      cell: ({ row }) => (
        <span className={UI_TEXT.body}>
          {formatDate(row.original.checkInDate)} –{" "}
          {formatDate(row.original.checkOutDate)}
        </span>
      ),
    },
    {
      id: "rooms",
      header: header("Rooms Reserved"),
      cell: ({ row }) => (
        <div className={UI_STACK.xxs}>
          <span className={UI_TEXT.figure}>
            {row.original.roomsReserved}
          </span>
          <span className={`${UI_TEXT.caption} tabular-nums`}>
            {row.original.roomsAllocated} allocated · capacity{" "}
            {row.original.roomCapacity}
          </span>
        </div>
      ),
    },
    {
      id: "assigned",
      header: header("Pilgrims Assigned"),
      cell: ({ row }) => (
        <span className={UI_TEXT.figure}>
          {row.original.pilgrimsAssigned} / {row.original.pilgrimCount}
        </span>
      ),
    },
    {
      id: "confirmation",
      header: header("Confirmation Status"),
      cell: ({ row }) => (
        <StatusDot
          tone={supplierStatusTone(row.original.status)}
          label={
            SUPPLIER_STATUS_LABELS[row.original.status] ?? row.original.status
          }
        />
      ),
    },
    {
      id: "rooming",
      header: header("Rooming Status"),
      cell: ({ row }) => (
        <StatusDot
          tone={row.original.roomingTone}
          label={row.original.roomingLabel}
        />
      ),
    },
    {
      id: "actions",
      header: header(""),
      cell: ({ row }) => {
        const item = row.original;
        return (
          <div
            className={UI_ROW.tight}
            onClick={(e) => e.stopPropagation()}
          >
            {can.manageRooming && (
              <Button
                variant="ghost"
                size="sm"
                disabled={isPending}
                onClick={() => autoAssign(item.groupId, item.id)}
              >
                Auto-Assign Rooms
              </Button>
            )}
            <Button
              variant="ghost"
              size="sm"
              onClick={() =>
                router.push(`/departure-groups/${item.groupId}?tab=hotels`)
              }
            >
              Open Rooming Board
            </Button>
          </div>
        );
      },
      enableSorting: false,
    },
  ];

  const activeView = view ?? "stay-risks";

  return (
    <div className={UI_STACK.card}>
      <RoomAssignmentOutcomeDialog outcome={outcome} onClose={() => setOutcome(null)} />
      <Tabs
        value={activeView}
        onValueChange={(next) =>
          router.replace(
            operationsWorkspaceHref(
              "accommodation",
              next === "rooming-board" ? "rooming-board" : null,
            ),
          )
        }
      >
        <TabsList>
          <TabsTrigger value="stay-risks">Stay risk queue</TabsTrigger>
          <TabsTrigger value="rooming-board">Rooming board</TabsTrigger>
        </TabsList>
      </Tabs>

      {view === "rooming-board" ? (
        roomingBoardRooms ? (
          <RoomingBoardPanel rooms={roomingBoardRooms} />
        ) : (
          <p className={UI_TEXT.bodyMuted}>
            Loading the rooming board…
          </p>
        )
      ) : (
        <DataTable
          heading={<SectionHeading title="Stay Risk Queue" />}
          columns={columns}
          data={sorted}
          search={search}
          onSearchChange={setSearchInput}
          searchPlaceholder="Search group, hotel, supplier…"
          resetPageToken={search}
          emptyMessage="No accommodation blocks on active groups."
        />
      )}
    </div>
  );
};

export default AccommodationRoomingTab;
