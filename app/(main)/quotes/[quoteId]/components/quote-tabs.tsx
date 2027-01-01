import { useLeadText } from "@/app/(main)/leads/use-lead-text";
import { useTranslations } from "next-intl";
import { useDataLabel } from "@/lib/i18n/use-data-label";
import { KpiCard, KpiRow } from "@/components/data-table/kpi-card";
import {
  DetailSection,
  Field,
  FieldGrid,
  Row,
  RowList,
} from "@/components/shared/detail-field";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/tone-badge";
import { UI_ROW, UI_STACK, UI_TEXT, UI_ICON } from "@/design-tokens";
import type { LeadActivityRow, LeadQuoteRow } from "@/lib/types/leads";

import {
  formatDate,
  formatExactLKR,
  ROOM_PREFERENCE_LABELS,
} from "@/app/(main)/leads/utils";
import { DollarSign, PiggyBank, Tag } from "lucide-react";

export function QuoteOverviewTab({ quote }: { quote: LeadQuoteRow }) {
  const td = useTranslations("quotes");
  const words = useLeadText();
  const say = useDataLabel();
  const { adults, children } = quote;
  const travellers = [
    td("adults", { count: adults }),
    children > 0 ? td("children", { count: children }) : null,
  ]
    .filter(Boolean)
    .join(", ");

  return (
    <DetailSection title={say("Quote Information")}>
      <FieldGrid>
        <Field label={say("Package")} value={quote.pricing_snapshot.packageName} />
        <Field label={say("Group")} value={quote.pricing_snapshot.groupLabel} />
        <Field label={say("Dates")} value={quote.pricing_snapshot.groupDates} />
        <Field
          label={say("Room preference")}
          value={say(ROOM_PREFERENCE_LABELS[quote.room_preference])}
        />
        <Field label={say("Travellers")} value={travellers} />
        <Field
          label={say("Sent")}
          value={quote.sent_at ? formatDate(quote.sent_at, words) : say("Not yet sent")}
        />
        <Field label={say("Valid until")} value={formatDate(quote.valid_until, words)} />
        <Field label={say("Created by")} value={quote.created_by_name} />
        {quote.cancelled_at && (
          <Field
            label={say("Cancelled")}
            value={[formatDate(quote.cancelled_at, words), quote.rejection_reason]
              .filter(Boolean)
              .join(" — ")}
          />
        )}
      </FieldGrid>
    </DetailSection>
  );
}

function LineList({ title, lines }: { title: string; lines: string[] }) {
  if (lines.length === 0) return null;
  return (
    <div className={UI_STACK.xs}>
      <h3 className={UI_TEXT.labelMuted}>{title}</h3>
      <ul className={`${UI_TEXT.body} list-disc pl-5`}>
        {lines.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
    </div>
  );
}

export function QuoteCommercialsTab({
  quote,
  canExtend,
  pending,
  onExtend,
}: {
  quote: LeadQuoteRow;
  canExtend: boolean;
  pending: boolean;
  onExtend: (days: number) => void;
}) {
  const td = useTranslations("quotes");
  const words = useLeadText();
  const say = useDataLabel();
  const hasDiscount = quote.discount_amount > 0;

  return (
    <div className={UI_STACK.page}>
      <KpiRow columns={3}>
        <KpiCard
          icon={<DollarSign className={UI_ICON.mdMuted} />}
          title={say("Total")}
          value={formatExactLKR(quote.total_lkr)}
          desc={
            hasDiscount
              ? td("afterDiscount", { amount: formatExactLKR(quote.discount_amount) })
              : say("No discount applied")
          }
        />
        <KpiCard icon={<PiggyBank className={UI_ICON.mdMuted} />} title={say("Deposit")} value={formatExactLKR(quote.deposit_lkr)} />
        <KpiCard
          icon={<Tag className={UI_ICON.mdMuted} />}
          title={say("Price per person")}
          value={
            quote.price_per_person !== null
              ? formatExactLKR(quote.price_per_person)
              : "—"
          }
        />
      </KpiRow>

      {hasDiscount && (
        <DetailSection title={say("Discount")}>
          <FieldGrid>
            <Field
              label={say("Amount")}
              value={formatExactLKR(quote.discount_amount)}
            />
            <Field label={say("Reason")} value={quote.discount_reason} />
            <Field label={say("Approved by")} value={quote.discount_approved_by} />
          </FieldGrid>
        </DetailSection>
      )}

      {(quote.inclusions.length > 0 || quote.exclusions.length > 0) && (
        <DetailSection title={say("What's Covered")}>
          <div className="grid gap-4 sm:grid-cols-2">
            <LineList title={say("Inclusions")} lines={quote.inclusions} />
            <LineList title={say("Exclusions")} lines={quote.exclusions} />
          </div>
        </DetailSection>
      )}

      {canExtend && (
        <DetailSection
          title={say("Validity")}
          act={
            <div className={UI_ROW.actions}>
              {[3, 7].map((days) => (
                <Button
                  key={days}
                  size="sm"
                  variant="outline_without_border"
                  onClick={() => onExtend(days)}
                  disabled={pending}
                >
                  {td("extend", { days })}
                </Button>
              ))}
            </div>
          }
        >
          <p className={UI_TEXT.bodyMuted}>
            {td("validUntil", { date: formatDate(quote.valid_until, words) })}.
          </p>
        </DetailSection>
      )}
    </div>
  );
}

export function QuotePaymentPlanTab({ quote }: { quote: LeadQuoteRow }) {
  const words = useLeadText();
  const say = useDataLabel();
  return (
    <DetailSection title={say("Payment Plan")}>
      {quote.payment_milestones.length === 0 ? (
        <EmptyState
          title={say("No instalment schedule on this quote")}
          description={say("This quote was sent with only a total and deposit — converting it will use the departure group's own payment schedule.")}
        />
      ) : (
        <RowList>
          {quote.payment_milestones.map((milestone, index) => (
            <Row
              key={index}
              title={milestone.label}
              meta={
                milestone.dueDate
                  ? formatDate(milestone.dueDate, words)
                  : milestone.dueLabel
              }
              aside={
                <span className={UI_TEXT.figure}>
                  {formatExactLKR(milestone.amount)}
                </span>
              }
            />
          ))}
        </RowList>
      )}
    </DetailSection>
  );
}

export function QuoteActivityTab({
  activity,
}: {
  activity: LeadActivityRow[];
}) {
  const words = useLeadText();
  const say = useDataLabel();
  return (
    <DetailSection title={say("Activity")}>
      {activity.length === 0 ? (
        <EmptyState
          title={say("No activity yet")}
          description={say("Changes to this lead and its quotes will be listed here.")}
        />
      ) : (
        <RowList>
          {activity.map((entry) => (
            <Row
              key={entry.id}
              title={entry.message}
              meta={`${entry.actor_name} · ${formatDate(entry.created_at, words)}`}
            />
          ))}
        </RowList>
      )}
    </DetailSection>
  );
}
