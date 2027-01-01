"use client";

import { useTranslations } from "next-intl";
import { useDataLabel } from "@/lib/i18n/use-data-label";
import { format } from "date-fns";
import type { ReactNode } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { TONE_CLASS } from "@/lib/ui/tone";
import { cn } from "@/lib/utils";

import { JOURNEY_TYPE_LABELS, SALES_STATUS_LABELS, formatExactCurrency } from "../../utils";
import { COPY_LABELS, toNullableNumber } from "./group-editor-model";
import { marginSummary } from "./step-pricing";
import type { GroupEditorForm } from "./use-group-editor-form";
import { UI_STACK, UI_TEXT } from "@/design-tokens";

function Section({
  title,
  onEdit,
  children,
}: {
  title: string;
  onEdit: () => void;
  children: ReactNode;
}) {
  const say = useDataLabel();
  return (
    <section className={`${UI_STACK.md} border-b border-border/50 pb-5`}>
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-base font-medium">{title}</h3>
        <Button type="button" variant="ghost" size="sm" onClick={onEdit}>
          {say("Edit")}
        </Button>
      </div>
      <dl className="grid grid-cols-1 gap-x-6 gap-y-3 @lg:grid-cols-2 @3xl:grid-cols-3">
        {children}
      </dl>
    </section>
  );
}

function Item({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className={UI_TEXT.caption}>{label}</dt>
      <dd className="truncate text-sm font-medium">{value || "—"}</dd>
    </div>
  );
}

interface StepReviewProps {
  form: GroupEditorForm;
  /** 0-based step to jump back to. */
  onEditStep: (index: number) => void;
}

/** Step 4: everything the group will be created with, on one page. */
export default function StepReview({ form, onEditStep }: StepReviewProps) {
  const td = useTranslations("groups");
  const say = useDataLabel();
  const { selected, details, pricing, margin, flightRouting } = form;
  const badge = marginSummary(margin.marginPercent);
  const money = (value: number | "" | string) => {
    const amount = toNullableNumber(value);
    return amount === null ? "—" : formatExactCurrency(amount, pricing.currency);
  };
  const copied = COPY_LABELS.filter(({ key }) => form.copyOptions[key]);

  return (
    <div className={UI_STACK.page}>
      <Section title={say("Package template")} onEdit={() => onEditStep(0)}>
        <Item label={say("Package")} value={selected?.name} />
        <Item
          label={say("Journey")}
          value={selected ? say(JOURNEY_TYPE_LABELS[selected.journeyType]) : ""}
        />
        <Item label={say("Template code")} value={selected?.code} />
      </Section>

      <Section title={say("Group details")} onEdit={() => onEditStep(1)}>
        <Item label={say("Group name")} value={details.groupName} />
        <Item label={say("Group code")} value={details.groupCode} />
        <Item label={say("Branch")} value={details.branch} />
        <Item label={say("Departure")} value={format(details.departureDate, "PPP")} />
        <Item label={say("Return")} value={format(details.returnDate, "PPP")} />
        <Item
          label={say("Duration")}
          value={form.durationDays === null ? "" : td("days", { count: form.durationDays })}
        />
        <Item label={say("Capacity")} value={details.capacity} />
        <Item label={say("Minimum group size")} value={details.minimumGroupSize} />
        {details.minimumSizeDecisionDate && (
          <Item label={say("Minimum-size decision date")} value={details.minimumSizeDecisionDate} />
        )}
        <Item label={say("Sales status")} value={say(SALES_STATUS_LABELS[details.salesStatus])} />
        <Item label={say("Operations owner")} value={details.operationsOwnerName} />
        <Item label={say("Primary guide")} value={details.primaryGuideName} />
        <Item label={say("Waitlist")} value={say(details.waitlistEnabled ? "Enabled" : "Off")} />
      </Section>

      <Section title={say("Pricing")} onEdit={() => onEditStep(2)}>
        <Item label={say("Quad")} value={money(pricing.quadPrice)} />
        <Item label={say("Triple")} value={money(pricing.triplePrice)} />
        <Item label={say("Double")} value={money(pricing.doublePrice)} />
        <Item label={say("Single")} value={money(pricing.singlePrice)} />
        <Item label={say("Child")} value={money(pricing.childPrice)} />
        <Item label={say("Infant")} value={money(pricing.infantPrice)} />
        <Item label={say("Early bird")} value={money(pricing.earlyBirdPrice)} />
        <Item label={say("Advance deposit")} value={money(pricing.advanceDeposit)} />
        <div className="min-w-0">
          <dt className={UI_TEXT.caption}>{say("Margin")}</dt>
          <dd>
            <Badge
              variant="outline"
              className={cn("border-none text-xs font-normal", TONE_CLASS[badge.tone])}
            >
              {say(badge.label)}{badge.percent ? ` (${badge.percent}%)` : ""}
            </Badge>
          </dd>
        </div>
      </Section>

      <section className={UI_STACK.sm}>
        <h3 className="text-base font-medium">{say("What the group is created with")}</h3>
        <p className={UI_TEXT.meta}>
          {copied.length > 0
            ? td("copiedList", { items: copied.map(({ label }) => say(label).toLowerCase()).join("، ") })
            : say("Nothing is copied from the template.")}
        </p>
        {form.copyOptions.flights && flightRouting.flightsIncluded ? (
          <p className={UI_TEXT.meta}>
            {td("draftFlights")}
            {flightRouting.departureOrigin ? ` ${td("fromPlace", { place: flightRouting.departureOrigin })}` : ""}
            {flightRouting.arrivalGateway ? ` ${td("toPlace", { place: flightRouting.arrivalGateway })}` : ""}
            .
          </p>
        ) : null}
      </section>
    </div>
  );
}
