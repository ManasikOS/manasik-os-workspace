"use client";

import { passportText } from "../../../utils";
import type { ColumnDef } from "@tanstack/react-table";

import { header } from "@/components/data-table/sortable-header";

import { PilgrimFlightStatusBadge } from "../../../components/status-badges";
import type { DepartureGroupManifestRow } from "../../../types";
import PilgrimTicketCell from "../pilgrim-ticket-cell";

export function buildFlightTicketingColumns({
  say,
  departureGroupId,
  canManage,
  canViewPassports,
}: {
  say: (text: string) => string;
  departureGroupId: string;
  canManage: boolean;
  canViewPassports: boolean;
}): ColumnDef<DepartureGroupManifestRow>[] {
  return [
    {
      id: "pilgrim",
      header: header(say("Pilgrim")),
      cell: ({ row }) => (
        <span className="font-medium text-foreground">
          {row.original.fullName}
        </span>
      ),
    },
    {
      id: "passport",
      header: header(say("Passport")),
      cell: ({ row }) => (
        <span className="tabular-nums text-muted-foreground">
          {passportText(row.original.passportNumber, canViewPassports)}
        </span>
      ),
    },
    {
      id: "seatStatus",
      header: header(say("Seat Status")),
      cell: ({ row }) => (
        <span className="text-muted-foreground">
          {row.original.seatStatus.charAt(0) +
            row.original.seatStatus.slice(1).toLowerCase()}
        </span>
      ),
    },
    {
      id: "ticketStatus",
      header: header(say("Ticket Status")),
      cell: ({ row }) => (
        <PilgrimFlightStatusBadge value={row.original.flightStatus} />
      ),
    },
    {
      id: "ticketFile",
      header: header(say("Ticket File")),
      cell: ({ row }) => (
        <PilgrimTicketCell
          departureGroupId={departureGroupId}
          row={row.original}
          canManage={canManage}
        />
      ),
    },
  ];
}
