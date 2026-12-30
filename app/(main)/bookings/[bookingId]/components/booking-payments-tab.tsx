"use client";

import Link from "next/link";

import { KpiCard, KpiRow } from "@/components/data-table/kpi-card";
import { DetailSection } from "@/components/shared/detail-field";
import { Button } from "@/components/ui/button";
import { UI_STACK, UI_TEXT, UI_ICON } from "@/design-tokens";
import { TONE_TEXT } from "@/lib/ui/tone";

import type { DepartureGroupBooking } from "@/app/(main)/departure-groups/types";
import { formatDate, formatExactCurrency } from "@/app/(main)/departure-groups/utils";
import { CalendarClock, CircleCheck, Wallet } from "lucide-react";

export default function BookingPaymentsTab({
  booking,
  currency,
}: {
  booking: DepartureGroupBooking;
  currency: string;
}) {
  return (
    <div className={UI_STACK.page}>
      <KpiRow columns={3}>
        <KpiCard icon={<CircleCheck className={UI_ICON.mdMuted} />} title="Paid" value={formatExactCurrency(booking.amountPaid, currency)} />
        <KpiCard
          icon={<Wallet className={UI_ICON.mdMuted} />}
          title="Outstanding"
          value={formatExactCurrency(booking.outstandingBalance, currency)}
          desc={
            booking.outstandingBalance > 0 ? (
              <span className={TONE_TEXT.warning}>Payment due</span>
            ) : (
              <span className={TONE_TEXT.success}>Settled in full</span>
            )
          }
        />
        <KpiCard
          icon={<CalendarClock className={UI_ICON.mdMuted} />}
          title="Next due"
          value={booking.nextDueAt ? formatDate(booking.nextDueAt) : "Not set"}
        />
      </KpiRow>

      <DetailSection
        title="Transaction History"
        act={
          <Button
            size="sm"
            variant="outline_without_border"
            render={<Link href="/finance?view=receivables&subview=balances" />}
          >
            Open Finance
          </Button>
        }
      >
        <p className={UI_TEXT.bodyMuted}>
          Transactions, invoices and refunds for this booking are kept in Finance.
        </p>
      </DetailSection>
    </div>
  );
}
