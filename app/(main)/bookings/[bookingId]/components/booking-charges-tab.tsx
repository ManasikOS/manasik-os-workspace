"use client";

import { useTranslations } from "next-intl";
import { useDataLabel } from "@/lib/i18n/use-data-label";
import { KpiCard, KpiRow } from "@/components/data-table/kpi-card";
import { DetailSection, Row, RowList } from "@/components/shared/detail-field";
import { TONE_TEXT } from "@/lib/ui/tone";
import { cn } from "@/lib/utils";
import { UI_STACK, UI_TEXT, UI_ICON } from "@/design-tokens";

import { describeCharge, type ChargeDescriptionContext } from "@/app/(main)/departure-groups/billing-description";
import type { DepartureGroupManifestRow, PilgrimCharge } from "@/app/(main)/departure-groups/types";
import { formatExactCurrency } from "@/app/(main)/departure-groups/utils";
import { Clock, DollarSign, SlidersHorizontal } from "lucide-react";

function orderedCharges(charges: PilgrimCharge[]): PilgrimCharge[] {
  return charges
    .filter((c) => c.voidedAt === null)
    .sort((a, b) => {
      if (a.chargeType === "BASE_FARE" && b.chargeType !== "BASE_FARE")
        return -1;
      if (b.chargeType === "BASE_FARE" && a.chargeType !== "BASE_FARE")
        return 1;
      return Date.parse(a.createdAt) - Date.parse(b.createdAt);
    });
}

export default function BookingChargesTab({
  travellers,
  currency,
  descriptionContext,
}: {
  travellers: DepartureGroupManifestRow[];
  currency: string;
  descriptionContext: ChargeDescriptionContext;
}) {
  const td = useTranslations("bookings");
  const say = useDataLabel();
  const liveCharges = travellers.flatMap((t) =>
    t.charges.filter((c) => c.voidedAt === null),
  );
  const billableCharges = liveCharges.filter(
    (c) => !(c.requiresApproval && !c.approvedAt),
  );
  const pendingCharges = liveCharges.filter(
    (c) => c.requiresApproval && !c.approvedAt,
  );
  const baseFareTotal = billableCharges
    .filter((c) => c.chargeType === "BASE_FARE")
    .reduce((sum, c) => sum + c.amount * c.quantity, 0);
  const customisationsTotal = billableCharges
    .filter((c) => c.chargeType !== "BASE_FARE")
    .reduce((sum, c) => sum + c.amount * c.quantity, 0);
  const pendingTotal = pendingCharges.reduce(
    (sum, c) => sum + c.amount * c.quantity,
    0,
  );

  return (
    <div className={UI_STACK.page}>
      <KpiRow columns={3}>
        <KpiCard icon={<DollarSign className={UI_ICON.mdMuted} />} title={say("Base fare")} value={formatExactCurrency(baseFareTotal, currency)} />
        <KpiCard icon={<SlidersHorizontal className={UI_ICON.mdMuted} />} title={say("Customisations")} value={formatExactCurrency(customisationsTotal, currency)} />
        <KpiCard
          icon={<Clock className={UI_ICON.mdMuted} />}
          title={say("Pending approval")}
          value={formatExactCurrency(pendingTotal, currency)}
          desc={
            pendingTotal !== 0 ? (
              <span className={TONE_TEXT.warning}>{say("Not yet billed")}</span>
            ) : (
              say("Nothing waiting")
            )
          }
        />
      </KpiRow>

      {travellers.map((traveller) => {
        const live = orderedCharges(traveller.charges);
        if (live.length === 0) return null;
        const subtotal = live.reduce((sum, c) => sum + c.amount * c.quantity, 0);
        const voided = traveller.charges.filter((c) => c.voidedAt !== null);

        return (
          <DetailSection
            key={traveller.id}
            title={traveller.fullName}
            act={
              <span className={`${UI_TEXT.figure} font-medium`}>
                {formatExactCurrency(subtotal, currency)}
              </span>
            }
          >
            <RowList>
              {live.map((charge) => {
                const deviation = traveller.deviations.find((d) => d.chargeId === charge.id);
                const { title, details } = describeCharge(charge, deviation, descriptionContext);
                return (
                  <Row
                    key={charge.id}
                    title={title}
                    meta={details.join(" · ") || undefined}
                    aside={
                      <span
                        className={cn(
                          UI_TEXT.figure,
                          charge.amount < 0 && TONE_TEXT.success,
                        )}
                      >
                        {charge.amount < 0 ? "-" : ""}
                        {formatExactCurrency(Math.abs(charge.amount) * charge.quantity, currency)}
                      </span>
                    }
                  >
                    {charge.requiresApproval && !charge.approvedAt && (
                      <p className={cn("text-xs", TONE_TEXT.warning)}>{say("Awaiting approval")}</p>
                    )}
                  </Row>
                );
              })}
            </RowList>
            {voided.length > 0 && (
              <details className={UI_TEXT.caption}>
                <summary className="cursor-pointer">
                  {td("voidedLines", { count: voided.length })}
                </summary>
                <div className={`${UI_STACK.xs} mt-1`}>
                  {voided.map((c) => (
                    <p key={c.id} className="line-through">
                      {c.label} — {formatExactCurrency(Math.abs(c.amount) * c.quantity, currency)}
                      {c.voidReason ? ` · ${c.voidReason}` : ""}
                    </p>
                  ))}
                </div>
              </details>
            )}
          </DetailSection>
        );
      })}
    </div>
  );
}
