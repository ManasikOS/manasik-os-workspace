"use client";

import { useTranslations } from "next-intl";
import { useDataLabel } from "@/lib/i18n/use-data-label";
import { createContext, useContext, type ReactNode } from "react";
import { createPortal } from "react-dom";

import { UI_PANEL, UI_STACK, UI_TEXT } from "@/design-tokens";
import { cn } from "@/lib/utils";

import type { DepartureGroupBooking, RoomType } from "../../../../types";
import { ROOM_TYPE_LABELS, formatLedgerAmount } from "../../../../utils";

/**
 * The sheet's right-hand column. The sheet provides the node and the booking;
 * whichever form is open portals its own live figures into it, so no form state
 * has to be lifted or mirrored.
 */
export const ImpactContext = createContext<{
  target: HTMLElement | null;
  booking: DepartureGroupBooking | null;
  currency: string;
  showFinance: boolean;
  /** Cancel from inside the sheet, which asks before dropping edits. */
  cancel?: () => void;
} | null>(null);

/** Label/value pairs separated by hairlines, with the figures right-aligned. */
export function ImpactRows({
  rows,
  className,
}: {
  rows: { label: string; value: ReactNode; stacked?: boolean }[];
  className?: string;
}) {
  const say = useDataLabel();
  return (
    <dl className={cn("divide-y divide-border/40", className)}>
      {rows.map((row) => (
        <div
          key={row.label}
          className={cn(
            "flex gap-x-3 gap-y-0.5 py-2",
            row.stacked ? "flex-col" : "flex-wrap justify-between",
          )}
        >
          <dt className={UI_TEXT.meta}>{say(row.label)}</dt>
          <dd
            className={cn(
              UI_TEXT.number,
              !row.stacked && "ml-auto text-right whitespace-nowrap tabular-nums",
            )}
          >
            {row.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** `before`, or `before → after` when the change moves it. */
export function moneyChange(before: number, after: number, currency: string) {
  return (
    <>
      {formatLedgerAmount(before, currency)}
      {after !== before && (
        <span className="block font-medium">
          → {formatLedgerAmount(after, currency)}
        </span>
      )}
    </>
  );
}

export function ImpactPanel({
  charge = 0,
  onApproval = false,
  nextOccupancy,
  nextTotal,
  nextOutstanding,
  noteLabel = "Manifest note",
  note,
}: {
  /** What this change adds to (or takes off) the booking total. */
  charge?: number;
  /** The charge only reaches the balance once someone approves it. */
  onApproval?: boolean;
  nextOccupancy?: RoomType;
  nextTotal?: number;
  nextOutstanding?: number;
  noteLabel?: string;
  note?: string;
}) {
  const td = useTranslations("detail");
  const say = useDataLabel();
  const context = useContext(ImpactContext);
  if (!context?.target || !context.booking) return null;

  const { booking, currency, showFinance } = context;
  const total = nextTotal ?? booking.totalBookingValue + charge;
  const outstanding =
    nextOutstanding ??
    (charge
      ? Math.max(total - booking.amountPaid, 0)
      : booking.outstandingBalance);
  const occupancy = booking.roomOccupancyPreference;
  const suffix = onApproval && charge ? " (on approval)" : "";

  return createPortal(
    <div className={UI_STACK.sm}>
      <h3 className={cn(UI_TEXT.label, "flex h-10 items-center")}>{say("Impact")}</h3>
      <ImpactRows
        className={`${UI_PANEL.summary} py-0.5`}
        rows={[
          {
            label: "Current occupancy",
            value: (
              <>
                {say(ROOM_TYPE_LABELS[occupancy])}
                {nextOccupancy && nextOccupancy !== occupancy && (
                  <span className="font-medium">
                    {" "}
                    → {say(ROOM_TYPE_LABELS[nextOccupancy])}
                  </span>
                )}
              </>
            ),
          },
          {
            label: td("deltaCharge", { suffix }),
            value: `${charge > 0 ? "+" : ""}${formatLedgerAmount(charge, currency)}`,
          },
          ...(showFinance
            ? [
                {
                  label: "Total booking value",
                  value: moneyChange(booking.totalBookingValue, total, currency),
                },
                {
                  label: "Amount paid",
                  value: formatLedgerAmount(booking.amountPaid, currency),
                },
                {
                  label: td("outstandingSuffix", { suffix }),
                  value: moneyChange(
                    booking.outstandingBalance,
                    outstanding,
                    currency,
                  ),
                },
              ]
            : []),
          { label: noteLabel, value: note || "—", stacked: true },
        ]}
      />
    </div>,
    context.target,
  );
}
