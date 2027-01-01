"use client";

import { useLocale } from "next-intl";
import { useDataLabel } from "@/lib/i18n/use-data-label";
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
  const locale = useLocale();
  const say = useDataLabel();
  return (
    <div className={UI_STACK.page}>
      <KpiRow columns={3}>
        <KpiCard icon={<CircleCheck className={UI_ICON.mdMuted} />} title={say("Paid")} value={formatExactCurrency(booking.amountPaid, currency)} />
        <KpiCard
          icon={<Wallet className={UI_ICON.mdMuted} />}
          title={say("Outstanding")}
          value={formatExactCurrency(booking.outstandingBalance, currency)}
          desc={
            booking.outstandingBalance > 0 ? (
              <span className={TONE_TEXT.warning}>{say("Payment due")}</span>
            ) : (
              <span className={TONE_TEXT.success}>{say("Settled in full")}</span>
            )
          }
        />
        <KpiCard
          icon={<CalendarClock className={UI_ICON.mdMuted} />}
          title={say("Next due")}
          value={booking.nextDueAt ? formatDate(booking.nextDueAt, locale) : say("Not set")}
        />
      </KpiRow>

      <DetailSection
        title={say("Transaction History")}
        act={
          <Button
            size="sm"
            variant="outline_without_border"
            render={<Link href="/finance?view=receivables&subview=balances" />}
          >
            {say("Open Finance")}
          </Button>
        }
      >
        <p className={UI_TEXT.bodyMuted}>
          {say("Transactions, invoices and refunds for this booking are kept in Finance.")}
        </p>
      </DetailSection>
    </div>
  );
}
