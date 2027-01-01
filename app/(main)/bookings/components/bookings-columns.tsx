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
  say,
  td,
}: {
  showFinance: boolean;
  say: (text: string) => string;
  td: (key: string, values?: Record<string, string>) => string;
}): ColumnDef<CrossGroupBookingRow>[] {
  const financeColumns: ColumnDef<CrossGroupBookingRow>[] = showFinance
    ? [
        {
          id: "value",
          header: header(say("Total")),
          cell: ({ row }) => (
            <span className="tabular-nums">
              {formatExactCurrency(row.original.totalBookingValue ?? 0, row.original.currency)}
            </span>
          ),
        },
        {
          id: "paid",
          header: header(say("Paid")),
          cell: ({ row }) => (
            <span className={`tabular-nums ${TONE_TEXT.success}`}>
              {formatExactCurrency(row.original.amountPaid ?? 0, row.original.currency)}
            </span>
          ),
        },
        {
          id: "balance",
          header: header(say("Outstanding")),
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
      header: header(say("Reference")),
      cell: ({ row }) => (
        <div className="min-w-0">
          <div className={UI_ROW.icon}>
            <span className="font-medium">{row.original.bookingReference}</span>
            {row.original.bookingType === "CUSTOM" && <Badge variant="secondary">{say("Custom")}</Badge>}
          </div>
          {row.original.payerName && (
            <p className={`${UI_TEXT.caption} truncate`}>{td("payerNamed", { name: row.original.payerName })}</p>
          )}
        </div>
      ),
    },
    {
      id: "primaryContact",
      header: header(say("Primary Contact")),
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
      header: header(say("Group")),
      cell: ({ row }) => (
        <div className="min-w-0">
          <p className="truncate">{row.original.groupName}</p>
          <p className={`${UI_TEXT.caption} truncate`}>{row.original.groupCode}</p>
        </div>
      ),
    },
    {
      id: "travellers",
      header: header(say("Travellers")),
      cell: ({ row }) => <span className="tabular-nums">{row.original.travellerCount}</span>,
    },
    {
      id: "occupancy",
      header: header(say("Occupancy")),
      cell: ({ row }) =>
        say(
        ROOM_TYPE_LABELS[row.original.roomOccupancyPreference as RoomType] ??
          row.original.roomOccupancyPreference,
      ),
    },
    ...financeColumns,
    {
      id: "status",
      header: header(say("Status")),
      cell: ({ row }) => <BookingStatusBadge value={row.original.bookingStatus} />,
    },
  ];
}
