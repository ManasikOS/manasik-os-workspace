"use client";

import { useDataLabel } from "@/lib/i18n/use-data-label";
import type { ReactNode } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { Wrench } from "lucide-react";

import { header } from "@/components/data-table/sortable-header";
import { Badge } from "@/components/ui/badge";
import { TONE_TEXT } from "@/lib/ui/tone";

import {
  BookingStatusBadge,
  PaymentStatusBadge,
  ProgressBar,
  SeatStatusBadge,
  VisaStatusBadge,
} from "../../../components/status-badges";
import type {
  DepartureGroupBooking,
  DepartureGroupManifestRow,
} from "../../../types";
import {
  ROOM_TYPE_LABELS,
  formatExactCurrency,
  initialsOf,
} from "../../../utils";
import { UI_STACK, UI_TEXT } from "@/design-tokens";

const CITY_LABELS: Record<string, string> = {
  MAKKAH: "Makkah",
  MADINAH: "Madinah",
  MINA: "Mina",
  ARAFAT: "Arafat",
  OTHER: "Other",
};

export function DepartureCustomisationCountBadge({
  pilgrim,
}: {
  pilgrim: DepartureGroupManifestRow;
}) {
  const say = useDataLabel();
  const count =
    pilgrim.deviations.filter(
      (deviation) =>
        deviation.status !== "DECLINED" && deviation.status !== "CANCELLED",
    ).length +
    pilgrim.charges.filter(
      (charge) => !charge.voidedAt && charge.chargeType !== "BASE_FARE",
    ).length;

  return (
    <Badge className="w-fit bg-primary/10 text-primary">
      <Wrench /> {count || say("Yes")}
    </Badge>
  );
}

export function buildDeparturePilgrimColumns({
  say,
  showPricing,
  renderActions,
  renderCustomisations,
}: {
  say: (text: string) => string;
  showPricing: boolean;
  renderActions: (pilgrim: DepartureGroupManifestRow) => ReactNode;
  renderCustomisations: (pilgrim: DepartureGroupManifestRow) => ReactNode;
}): ColumnDef<DepartureGroupManifestRow>[] {
  return [
    {
      id: "pilgrim",
      header: header(say("Pilgrim")),
      cell: ({ row }) => (
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-medium text-primary">
            {initialsOf(row.original.fullName)}
          </div>
          <div className="min-w-0">
            <p className={`${UI_TEXT.bodyStrong} truncate`}>
              {row.original.fullName}
            </p>
            <p className={`${UI_TEXT.caption} truncate`}>
              {row.original.passportNumber ?? row.original.phone ?? "—"}
            </p>
          </div>
        </div>
      ),
    },
    {
      id: "booking",
      header: header(say("Booking / Family")),
      cell: ({ row }) => (
        <div className={`${UI_STACK.xs} min-w-0`}>
          <Badge variant="outline" className={`${UI_TEXT.meta} w-fit max-w-full rounded-sm`}>
            <span className="truncate">{row.original.bookingReference}</span>
          </Badge>
          <span className={`${UI_TEXT.caption} truncate`}>
            {row.original.bookingLabel}
          </span>
        </div>
      ),
    },
    {
      id: "roomType",
      header: header(say("Room Type")),
      cell: ({ row }) => say(ROOM_TYPE_LABELS[row.original.roomTypePreference]),
    },
    {
      id: "payment",
      header: header(say("Payment Status")),
      cell: ({ row }) => <PaymentStatusBadge value={row.original.paymentStatus} />,
    },
    {
      id: "documents",
      header: header(say("Documents")),
      cell: ({ row }) => (
        <div className={`${UI_STACK.xs} min-w-24`}>
          <span className="text-xs">
            {row.original.documentsCompleted} / {row.original.documentsRequired} {say("complete")}
          </span>
          <ProgressBar percent={row.original.documentCompletionPercent} />
        </div>
      ),
    },
    {
      id: "visa",
      header: header(say("Visa")),
      cell: ({ row }) => <VisaStatusBadge value={row.original.visaStatus} />,
    },
    {
      id: "roomAssigned",
      header: header(say("Room Assigned")),
      cell: ({ row }) => {
        const rooms = row.original.roomAssignments
          .map(
            (assignment) =>
              `${say(CITY_LABELS[assignment.city] ?? assignment.city)}: ${assignment.roomLabel}`,
          )
          .join(" · ");
        return <span className="max-w-56 whitespace-normal text-xs">{rooms || say("Room unassigned")}</span>;
      },
    },
    {
      id: "seat",
      header: header(say("Seat Status")),
      cell: ({ row }) => <SeatStatusBadge value={row.original.seatStatus} />,
    },
    {
      id: "emergencyContact",
      header: header(say("Emergency Contact")),
      cell: ({ row }) => (
        <span
          className={
            row.original.emergencyContactStatus === "COMPLETE"
              ? TONE_TEXT.success
              : TONE_TEXT.warning
          }
        >
          {row.original.emergencyContactStatus === "COMPLETE"
            ? say("Complete")
            : row.original.emergencyContactStatus === "INCOMPLETE"
              ? say("Incomplete")
              : say("Missing")}
        </span>
      ),
    },
    ...(showPricing
      ? [
          {
            id: "totalPrice",
            header: header(say("Total Price")),
            cell: ({ row }: { row: { original: DepartureGroupManifestRow } }) => (
              <span className="whitespace-nowrap tabular-nums">
                {formatExactCurrency(row.original.totalPrice ?? 0)}
              </span>
            ),
          } satisfies ColumnDef<DepartureGroupManifestRow>,
        ]
      : []),
    {
      id: "customised",
      header: header(say("Customised")),
      cell: ({ row }) =>
        row.original.hasCustomisations ? (
          renderCustomisations(row.original)
        ) : (
          <span className={UI_TEXT.caption}>{say("Standard")}</span>
        ),
    },
    {
      id: "actions",
      header: () => <span className="sr-only">{say("Actions")}</span>,
      cell: ({ row }) => renderActions(row.original),
    },
  ];
}

export function buildDepartureBookingColumns({
  say,
  showFinance,
  renderActions,
  renderOccupancy,
}: {
  say: (text: string) => string;
  showFinance: boolean;
  renderActions: (booking: DepartureGroupBooking) => ReactNode;
  /** Replaces the plain occupancy label, e.g. with a quick-change control. */
  renderOccupancy?: (booking: DepartureGroupBooking) => ReactNode;
}): ColumnDef<DepartureGroupBooking>[] {
  const financeColumns: ColumnDef<DepartureGroupBooking>[] = showFinance
    ? [
        {
          id: "value",
          header: header(say("Value")),
          cell: ({ row }) => formatExactCurrency(row.original.totalBookingValue),
        },
        {
          id: "paid",
          header: header(say("Paid")),
          cell: ({ row }) => (
            <span className={TONE_TEXT.success}>
              {formatExactCurrency(row.original.amountPaid)}
            </span>
          ),
        },
        {
          id: "balance",
          header: header(say("Balance")),
          cell: ({ row }) => (
            <span className={row.original.outstandingBalance > 0 ? "text-destructive" : "text-muted-foreground"}>
              {formatExactCurrency(row.original.outstandingBalance)}
            </span>
          ),
        },
      ]
    : [];

  return [
    {
      id: "reference",
      header: header(say("Reference")),
      cell: ({ row }) => <span className="font-medium">{row.original.bookingReference}</span>,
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
      id: "travellers",
      header: header(say("Travellers")),
      cell: ({ row }) => row.original.travellerCount,
    },
    {
      id: "occupancy",
      header: header(say("Room preference")),
      cell: ({ row }) =>
        renderOccupancy?.(row.original) ??
        say(ROOM_TYPE_LABELS[row.original.roomOccupancyPreference]),
    },
    ...financeColumns,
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
