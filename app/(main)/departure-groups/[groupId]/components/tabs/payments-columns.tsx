"use client";

import type { ReactNode } from "react";
import type { ColumnDef } from "@tanstack/react-table";

import { header } from "@/components/data-table/sortable-header";
import { TONE_TEXT } from "@/lib/ui/tone";
import { cn } from "@/lib/utils";

import { BookingStatusBadge } from "../../../components/status-badges";
import type { DepartureGroupBooking } from "../../../types";
import { formatDate, formatLedgerAmount } from "../../../utils";

/** Money columns line up on the right so their digits stack. */
function amountColumn(
  id: string,
  label: string,
  value: (booking: DepartureGroupBooking) => number,
  currency: string,
  tone: (amount: number) => string = () => "text-foreground",
): ColumnDef<DepartureGroupBooking> {
  const AmountHeader = () => (
    <span className="block text-right text-sm font-medium tracking-tight">
      {label}
    </span>
  );
  // The name DataTable reads the column's label from on mobile.
  AmountHeader.displayName = `ColumnHeader(${label})`;

  return {
    id,
    header: AmountHeader,
    cell: ({ row }) => {
      const amount = value(row.original);
      return (
        <span className={cn("block text-right text-xs tabular-nums", tone(amount))}>
          {formatLedgerAmount(amount, currency)}
        </span>
      );
    },
  };
}

export function buildPaymentLedgerColumns({
  currency,
  overdueBookingIds,
  renderActions,
}: {
  currency: string;
  overdueBookingIds: Set<string>;
  renderActions: (booking: DepartureGroupBooking) => ReactNode;
}): ColumnDef<DepartureGroupBooking>[] {
  return [
    {
      id: "booking",
      header: header("Booking"),
      cell: ({ row }) => (
        <div className="text-sm text-foreground">
          {row.original.primaryContactName}
          <span className="block text-[11px] text-muted-foreground tabular-nums">
            {row.original.bookingReference}
          </span>
        </div>
      ),
    },
    {
      id: "travellers",
      header: header("Travellers"),
      cell: ({ row }) => (
        <span className="text-xs tabular-nums text-foreground">
          {row.original.travellerCount}
        </span>
      ),
    },
    amountColumn("average", "Avg / traveller", (b) => b.packagePricePerPerson, currency),
    amountColumn("total", "Total value", (b) => b.totalBookingValue, currency),
    amountColumn("paid", "Paid", (b) => b.amountPaid, currency, () => TONE_TEXT.success),
    amountColumn("balance", "Balance", (b) => b.outstandingBalance, currency, (amount) =>
      amount > 0 ? "font-medium text-foreground" : "text-muted-foreground",
    ),
    {
      id: "nextDue",
      header: header("Next due"),
      cell: ({ row }) => {
        const overdue =
          row.original.bookingStatus !== "CANCELLED" &&
          overdueBookingIds.has(row.original.id);
        return (
          <div
            className={cn(
              "text-xs tabular-nums",
              overdue ? "text-foreground" : "text-muted-foreground",
            )}
          >
            {formatDate(row.original.nextDueAt)}
            {overdue && (
              <span className="block text-[10px] font-medium text-destructive">
                Overdue
              </span>
            )}
          </div>
        );
      },
    },
    {
      id: "status",
      header: header("Status"),
      cell: ({ row }) => <BookingStatusBadge value={row.original.bookingStatus} />,
    },
    {
      id: "actions",
      header: () => <span className="sr-only">Actions</span>,
      cell: ({ row }) => renderActions(row.original),
    },
  ];
}
