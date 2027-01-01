"use client";

import type { ReactNode } from "react";
import type { ColumnDef } from "@tanstack/react-table";

import { header } from "@/components/data-table/sortable-header";
import { TONE_TEXT } from "@/lib/ui/tone";
import { cn } from "@/lib/utils";

import { BookingStatusBadge } from "../../../components/status-badges";
import type { DepartureGroupBooking } from "../../../types";
import { formatDate, formatLedgerAmount } from "../../../utils";
import { UI_TEXT } from "@/design-tokens";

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
  say,
  currency,
  overdueBookingIds,
  renderActions,
}: {
  currency: string;
  say: (text: string) => string;
  overdueBookingIds: Set<string>;
  renderActions: (booking: DepartureGroupBooking) => ReactNode;
}): ColumnDef<DepartureGroupBooking>[] {
  return [
    {
      id: "booking",
      header: header(say("Booking")),
      cell: ({ row }) => (
        <div className={UI_TEXT.body}>
          {row.original.primaryContactName}
          <span className={`${UI_TEXT.caption} block tabular-nums`}>
            {row.original.bookingReference}
          </span>
        </div>
      ),
    },
    {
      id: "travellers",
      header: header(say("Travellers")),
      cell: ({ row }) => (
        <span className={UI_TEXT.number}>
          {row.original.travellerCount}
        </span>
      ),
    },
    amountColumn("average", say("Avg / traveller"), (b) => b.packagePricePerPerson, currency),
    amountColumn("total", say("Total value"), (b) => b.totalBookingValue, currency),
    amountColumn("paid", say("Paid"), (b) => b.amountPaid, currency, () => TONE_TEXT.success),
    amountColumn("balance", say("Balance"), (b) => b.outstandingBalance, currency, (amount) =>
      amount > 0 ? "font-medium text-foreground" : "text-muted-foreground",
    ),
    {
      id: "nextDue",
      header: header(say("Next due")),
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
              <span className="block text-xs font-medium text-destructive">
                {say("Overdue")}

              </span>
            )}
          </div>
        );
      },
    },
    {
      id: "status",
      header: header(say("Status")),
      cell: ({ row }) => <BookingStatusBadge value={row.original.bookingStatus} />,
    },
    {
      id: "actions",
      header: () => <span className="sr-only">{say("Actions")}</span>,
      cell: ({ row }) => renderActions(row.original),
    },
  ];
}
