"use client";

import React from "react";

import type { PackageRow } from "@/lib/types/database";
import { Badge } from "@/components/ui/badge";
import {
  DetailSection,
  Field,
  FieldGrid,
  Row,
  RowList,
  TabEmpty,
} from "@/components/shared/detail-field";
import { UI_STACK, UI_TEXT } from "@/design-tokens";

export default function PricingTab({ pkg }: { pkg: PackageRow }) {
  return (
    <div className={UI_STACK.page}>
      <p className={UI_TEXT.meta}>
        Room-occupancy prices and the internal cost estimate are set per
        Departure Group, not on the template — a template&apos;s price is not
        what every departure actually sells at. Only the reusable payment
        schedule and customer-facing policies live here.
      </p>

      <DetailSection title="Payment Milestones">
        {pkg.payment_milestones.length === 0 ? (
          <TabEmpty title="No payment milestones defined" />
        ) : (
          <RowList>
            {pkg.payment_milestones.map((m) => (
              <Row
                key={m.id}
                title={m.label}
                meta={
                  <>
                    {m.dueRule}
                    {m.daysBeforeDeparture
                      ? ` · ${m.daysBeforeDeparture} days before`
                      : ""}
                  </>
                }
                aside={
                  <div className={`${UI_STACK.xs} items-end`}>
                    <span className={UI_TEXT.figure}>
                      {m.amountType === "Percentage"
                        ? `${m.amount}%`
                        : m.amountType === "Remaining Balance"
                          ? "Remaining balance"
                          : m.amount
                            ? Number(m.amount).toLocaleString("en-US")
                            : "—"}
                    </span>
                    {m.refundable && (
                      <Badge variant="outline" className={UI_TEXT.micro}>
                        Refundable
                      </Badge>
                    )}
                  </div>
                }
              />
            ))}
          </RowList>
        )}
      </DetailSection>

      <DetailSection title="Policies">
        <FieldGrid>
          <Field label="Payment Terms" value={pkg.payment_terms} />
          <Field label="Cancellation Policy" value={pkg.cancellation_policy} />
          <Field label="Late Payment Policy" value={pkg.late_payment_policy} />
          <Field
            label="Price Change Disclaimer"
            value={pkg.price_change_disclaimer}
          />
        </FieldGrid>
      </DetailSection>
    </div>
  );
}
