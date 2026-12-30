"use client";

import SectionHeading from "@/components/shared/section-heading";
import { Card } from "@/components/ui/card";
import { TONE_TEXT } from "@/lib/ui/tone";
import { cn } from "@/lib/utils";
import { UI_ROW, UI_STACK, UI_TEXT } from "@/design-tokens";

import { describeCharge, type ChargeDescriptionContext } from "@/app/(main)/departure-groups/billing-description";
import type { DepartureGroupManifestRow, PilgrimCharge } from "@/app/(main)/departure-groups/types";
import { formatExactCurrency } from "@/app/(main)/departure-groups/utils";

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
          <Card className={`${UI_STACK.sm} p-4`}>
            <div className={UI_ROW.split}>
              <span className={UI_TEXT.bodyMuted}>
                Base fare
              </span>
              <span className={UI_TEXT.figure}>
                {formatExactCurrency(baseFareTotal, currency)}
              </span>
            </div>
            {customisationsTotal !== 0 && (
              <div className={UI_ROW.split}>
                <span className={UI_TEXT.bodyMuted}>
                  Customisations
                </span>
                <span className={UI_TEXT.figure}>
                  {formatExactCurrency(customisationsTotal, currency)}
                </span>
              </div>
            )}
            {pendingTotal !== 0 && (
              <div className={UI_ROW.split}>
                <span className={cn("text-sm", TONE_TEXT.warning)}>
                  Pending approval (not yet billed)
                </span>
                <span
                  className={cn("text-sm tabular-nums", TONE_TEXT.warning)}
                >
                  {formatExactCurrency(pendingTotal, currency)}
                </span>
              </div>
            )}
          </Card>

          <div>
            <SectionHeading title="Charges by traveller" />
            <div className={`${UI_STACK.md} mt-3`}>
              {travellers.map((traveller) => {
                const live = orderedCharges(traveller.charges);
                if (live.length === 0) return null;
                const subtotal = live.reduce(
                  (sum, c) => sum + c.amount * c.quantity,
                  0,
                );
                const voided = traveller.charges.filter(
                  (c) => c.voidedAt !== null,
                );

                return (
                  <Card
                    key={traveller.id}
                    className={`${UI_STACK.sm} p-4`}
                  >
                    <div className={UI_ROW.split}>
                      <span className={UI_TEXT.label}>
                        {traveller.fullName}
                      </span>
                      <span className={UI_TEXT.numberMuted}>
                        {formatExactCurrency(subtotal, currency)}
                      </span>
                    </div>
                    <div className="flex flex-col divide-y divide-border/20">
                      {live.map((charge) => {
                        const deviation = traveller.deviations.find(
                          (d) => d.chargeId === charge.id,
                        );
                        const { title, details } = describeCharge(
                          charge,
                          deviation,
                          descriptionContext,
                        );
                        return (
                          <div
                            key={charge.id}
                            className="flex items-start justify-between gap-3 py-2"
                          >
                            <div className="min-w-0">
                              <p className={`${UI_TEXT.body} truncate`}>
                                {title}
                              </p>
                              {details.map((line: string, i: number) => (
                                <p
                                  key={i}
                                  className={UI_TEXT.caption}
                                >
                                  {line}
                                </p>
                              ))}
                              {charge.requiresApproval &&
                                !charge.approvedAt && (
                                  <p
                                    className={`text-[11px] ${TONE_TEXT.warning}`}
                                  >
                                    Awaiting approval
                                  </p>
                                )}
                            </div>
                            <span
                              className={cn(
                                "text-sm tabular-nums shrink-0",
                                charge.amount < 0
                                  ? TONE_TEXT.success
                                  : "text-foreground",
                              )}
                            >
                              {charge.amount < 0 ? "-" : ""}
                              {formatExactCurrency(
                                Math.abs(charge.amount) * charge.quantity,
                                currency,
                              )}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                    {voided.length > 0 && (
                      <details className={UI_TEXT.caption}>
                        <summary className="cursor-pointer">
                          {voided.length} voided line
                          {voided.length === 1 ? "" : "s"}
                        </summary>
                        <div className={`${UI_STACK.xs} mt-1`}>
                          {voided.map((c) => (
                            <p key={c.id} className="line-through">
                              {c.label} —{" "}
                              {formatExactCurrency(
                                Math.abs(c.amount) * c.quantity,
                                currency,
                              )}
                              {c.voidReason ? ` · ${c.voidReason}` : ""}
                            </p>
                          ))}
                        </div>
                      </details>
                    )}
                  </Card>
                );
              })}
            </div>
          </div>
        </div>
  );
}
