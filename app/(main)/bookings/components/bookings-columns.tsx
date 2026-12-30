import type { ColumnDef } from "@tanstack/react-table";

import { header } from "@/components/data-table/sortable-header";
import { Badge } from "@/components/ui/badge";
import { UI_ROW, UI_TEXT } from "@/design-tokens";
import type { CrossGroupBookingRow } from "@/lib/data/operations/bookings-repository";
import { TONE_TEXT } from "@/lib/ui/tone";

import { BookingStatusBadge } from "@/app/(main)/departure-groups/components/status-badges";
import type { RoomType } from "@/app/(main)/departure-groups/types";
import { ROOM_TYPE_LABELS, formatExactCurrency } from "@/app/(main)/departure-groups/utils";

export function buildBookingColumns({
  showFinance,
}: {
  showFinance: boolean;
}): ColumnDef<CrossGroupBookingRow>[] {
  const financeColumns: ColumnDef<CrossGroupBookingRow>[] = showFinance
    ? [
        {
          id: "value",
          header: header("Total"),
          cell: ({ row }) => (
            <span className="tabular-nums">
              {formatExactCurrency(row.original.totalBookingValue ?? 0, row.original.currency)}
            </span>
          ),
        },
        {
          id: "paid",
          header: header("Paid"),
          cell: ({ row }) => (
            <span className={`tabular-nums ${TONE_TEXT.success}`}>
              {formatExactCurrency(row.original.amountPaid ?? 0, row.original.currency)}
            </span>
          ),
        },
        {
          id: "balance",
          header: header("Outstanding"),
          cell: ({ row }) => (
            <span
              className={`tabular-nums ${(row.original.outstandingBalance ?? 0) > 0 ? "text-destructive" : "text-muted-foreground"}`}
            >
              {formatExactCurrency(row.original.outstandingBalance ?? 0, row.original.currency)}
            </span>
          ),
        },
      ]
    : [];

  return [
    {
      id: "reference",
      header: header("Reference"),
      cell: ({ row }) => (
        <div className="min-w-0">
          <div className={UI_ROW.icon}>
            <span className="font-medium">{row.original.bookingReference}</span>
            {row.original.bookingType === "CUSTOM" && <Badge variant="secondary">Custom</Badge>}
          </div>
          {row.original.payerName && (
            <p className={`${UI_TEXT.caption} truncate`}>Payer: {row.original.payerName}</p>
          )}
        </div>
      ),
    },
    {
      id: "primaryContact",
      header: header("Primary Contact"),
      cell: ({ row }) => (
        <div className="min-w-0">
          <p className="truncate">{row.original.primaryContactName}</p>
          <p className={`${UI_TEXT.caption} truncate tabular-nums`}>
            {row.original.primaryContactPhone}
          </p>
        </div>
      ),
    },
    {
      id: "group",
      header: header("Group"),
      cell: ({ row }) => (
        <div className="min-w-0">
          <p className="truncate">{row.original.groupName}</p>
          <p className={`${UI_TEXT.caption} truncate`}>{row.original.groupCode}</p>
        </div>
      ),
    },
    {
      id: "travellers",
      header: header("Travellers"),
      cell: ({ row }) => <span className="tabular-nums">{row.original.travellerCount}</span>,
    },
    {
      id: "occupancy",
      header: header("Occupancy"),
      cell: ({ row }) =>
        ROOM_TYPE_LABELS[row.original.roomOccupancyPreference as RoomType] ??
        row.original.roomOccupancyPreference,
    },
    ...financeColumns,
    {
      id: "status",
      header: header("Status"),
      cell: ({ row }) => <BookingStatusBadge value={row.original.bookingStatus} />,
    },
  ];
}
