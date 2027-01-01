"use client";

import type { ColumnDef } from "@tanstack/react-table";
import { MoreHorizontal, Plane, ShieldCheck } from "lucide-react";
import React from "react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { header, sortableHeader } from "@/components/data-table/sortable-header";
import type { DataTableSort } from "@/components/data-table/data-table";
import { PersonChip, ProgressBar, ToneBadge } from "@/components/ui/tone-badge";
import { percentTone } from "@/lib/ui/tone";

import { UI_ICON, UI_ROW, UI_STACK, UI_TEXT } from "@/design-tokens";
import type { PilgrimListItem } from "../types";
import {
  FLIGHT_STATUS_LABELS,
  JOURNEY_STATUS_LABELS,
  JOURNEY_STATUS_TONES,
  JOURNEY_TYPE_LABELS,
  PAYMENT_STATUS_LABELS,
  PAYMENT_STATUS_TONES,
  ROOM_STATUS_LABELS,
  VISA_STATUS_LABELS,
  VISA_STATUS_TONES,
  daysRemainingLabel,
  formatExactLKR,
  readinessLabel,
  readinessTone,
  type PilgrimSort,
  type PilgrimSortField,
} from "../utils";

export interface PilgrimRowActions {
  onOpen: (item: PilgrimListItem) => void;
  onSendWhatsapp: (item: PilgrimListItem) => void;
  onSendPaymentReminder: (item: PilgrimListItem) => void;
}

export const PILGRIM_COLUMN_SORT_FIELDS: Record<string, PilgrimSortField> = {
  pilgrim: "fullName",
  departureGroup: "departureDate",
  documents: "documentPercent",
  payments: "outstandingBalance",
};

export function buildPilgrimColumns(
  sort: PilgrimSort,
  onSortChange: (sort: DataTableSort) => void,
  actions: PilgrimRowActions,
  say: (text: string) => string,
  td: (key: string, values?: Record<string, string>) => string,
): ColumnDef<PilgrimListItem>[] {
  return [
    {
      id: "pilgrim",
      header: sortableHeader(say("Pilgrim"), "fullName", sort, onSortChange),
      cell: ({ row }) => {
        const item = row.original;
        return (
          <div className={UI_STACK.xxs}>
            <PersonChip name={item.fullName} />
            <span className={`${UI_TEXT.caption} pl-8`}>
              {item.reference} · {item.city || "—"}
            </span>
          </div>
        );
      },
    },
    {
      id: "departureGroup",
      header: sortableHeader(say("Departure Group"), "departureDate", sort, onSortChange),
      cell: ({ row }) => {
        const item = row.original;
        return (
          <div className={UI_STACK.xxs}>
            <span className={UI_TEXT.bodyStrong}>{item.groupName}</span>
            <span className={UI_TEXT.caption}>{say(daysRemainingLabel(item.daysToDeparture))}</span>
          </div>
        );
      },
    },
    {
      id: "booking",
      header: header(say("Booking / Family")),
      cell: ({ row }) => {
        const item = row.original;
        return (
          <div className={UI_STACK.xxs}>
            <span className={UI_TEXT.body}>{item.bookingReference}</span>
            <span className={UI_TEXT.caption}>{item.primaryContactName}</span>
          </div>
        );
      },
    },
    {
      id: "journey",
      header: header(say("Journey")),
      cell: ({ row }) => (
        <ToneBadge tone="brand" label={say(JOURNEY_TYPE_LABELS[row.original.journeyType] ?? row.original.journeyType)} />
      ),
    },
    {
      id: "documents",
      header: sortableHeader(say("Documents"), "documentPercent", sort, onSortChange),
      cell: ({ row }) => {
        const item = row.original;
        return (
          <div className={`${UI_STACK.field} min-w-28`}>
            <span className={`${UI_TEXT.label} tabular-nums`}>
              {item.documentsCompleted} / {item.documentsRequired} {say("Documents")}
            </span>
            <ProgressBar percent={item.documentPercent} tone={percentTone(item.documentPercent)} className="h-1 w-24" />
          </div>
        );
      },
    },
    {
      id: "visa",
      header: header(say("Visa")),
      cell: ({ row }) => (
        <ToneBadge tone={VISA_STATUS_TONES[row.original.visaStatus] ?? "neutral"} label={say(VISA_STATUS_LABELS[row.original.visaStatus] ?? row.original.visaStatus)} />
      ),
    },
    {
      id: "payments",
      header: sortableHeader(say("Payments"), "outstandingBalance", sort, onSortChange),
      cell: ({ row }) => {
        const item = row.original;
        if (item.outstandingBalance <= 0) {
          return <ToneBadge tone="success" label={say("Paid")} />;
        }
        return (
          <div className={`${UI_STACK.xs} items-start`}>
            <ToneBadge tone={PAYMENT_STATUS_TONES[item.paymentStatus] ?? "warning"} label={say(PAYMENT_STATUS_LABELS[item.paymentStatus] ?? item.paymentStatus)} />
            <span className={UI_TEXT.caption}>{formatExactLKR(item.outstandingBalance)} {say("due")}</span>
          </div>
        );
      },
    },
    {
      id: "readiness",
      header: header(say("Readiness")),
      cell: ({ row }) => <ToneBadge tone={readinessTone(row.original.readiness)} label={say(readinessLabel(row.original.readiness))} />,
    },
    {
      id: "roomFlight",
      header: header(say("Room / Seat")),
      cell: ({ row }) => {
        const item = row.original;
        return (
          <div className={`${UI_TEXT.meta} flex items-center gap-3`}>
            <span className={UI_ROW.tight}>
              <ShieldCheck className={UI_ICON.sm} /> {say(ROOM_STATUS_LABELS[item.roomAssignmentStatus] ?? item.roomAssignmentStatus)}
            </span>
            <span className={UI_ROW.tight}>
              <Plane className={UI_ICON.sm} /> {say(FLIGHT_STATUS_LABELS[item.flightStatus] ?? item.flightStatus)}
            </span>
          </div>
        );
      },
    },
    {
      id: "actions",
      header: header(""),
      cell: ({ row }) => {
        const item = row.original;
        return (
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button variant="ghost" size="icon" aria-label={td("actionsFor", { name: item.fullName })} onClick={(e) => e.stopPropagation()}>
                  <MoreHorizontal />
                </Button>
              }
            />
            <DropdownMenuContent align="end" onClick={(e) => e.stopPropagation()}>
              <DropdownMenuItem onClick={() => actions.onOpen(item)}>{say("View profile")}</DropdownMenuItem>
              <DropdownMenuItem onClick={() => actions.onSendWhatsapp(item)}>{say("Send WhatsApp")}</DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => actions.onSendPaymentReminder(item)}>
                {say("Log payment reminder")}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        );
      },
    },
  ];
}

export const JOURNEY_STATUS_COLUMN_LABELS = JOURNEY_STATUS_LABELS;
export const JOURNEY_STATUS_COLUMN_TONES = JOURNEY_STATUS_TONES;
