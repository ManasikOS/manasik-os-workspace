"use client";

import Link from "next/link";

import { Card } from "@/components/ui/card";
import { TONE_TEXT } from "@/lib/ui/tone";
import { cn } from "@/lib/utils";
import { UI_ROW, UI_STACK, UI_TEXT } from "@/design-tokens";

import type { DepartureGroupBooking } from "@/app/(main)/departure-groups/types";
import { formatDate, formatExactCurrency } from "@/app/(main)/departure-groups/utils";

export default function BookingPaymentsTab({
  booking,
  currency,
}: {
  booking: DepartureGroupBooking;
  currency: string;
}) {
  return (
        <div className={UI_STACK.page}>
          <Card className={`${UI_STACK.sm} p-4`}>
            <div className={UI_ROW.split}>
              <span className={UI_TEXT.bodyMuted}>
                Amount paid
              </span>
              <span
                className={cn("text-sm tabular-nums", TONE_TEXT.success)}
              >
                {formatExactCurrency(booking.amountPaid, currency)}
              </span>
            </div>
            <div className={UI_ROW.split}>
              <span className={UI_TEXT.bodyMuted}>
                Outstanding balance
              </span>
              <span
                className={cn(
                  "text-sm tabular-nums",
                  booking.outstandingBalance > 0 && "text-destructive",
                )}
              >
                {formatExactCurrency(booking.outstandingBalance, currency)}
              </span>
            </div>
            {booking.nextDueAt && (
              <div className={UI_ROW.split}>
                <span className={UI_TEXT.bodyMuted}>
                  Next due
                </span>
                <span className={UI_TEXT.figure}>
                  {formatDate(booking.nextDueAt)}
                </span>
              </div>
            )}
          </Card>
          <p className={UI_TEXT.meta}>
            Full transaction history, invoices and refunds for this booking live
            in{" "}
            <Link
              href="/finance?view=receivables&subview=balances"
              className="underline"
            >
              Finance
            </Link>
            .
          </p>
        </div>
  );
}
