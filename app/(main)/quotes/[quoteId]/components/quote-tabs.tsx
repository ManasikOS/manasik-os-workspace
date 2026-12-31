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
  const { adults, children } = quote;
  const travellers = [
    `${adults} adult${adults === 1 ? "" : "s"}`,
    children > 0 ? `${children} child${children === 1 ? "" : "ren"}` : null,
  ]
    .filter(Boolean)
    .join(", ");

  return (
    <DetailSection title="Quote Information">
      <FieldGrid>
        <Field label="Package" value={quote.pricing_snapshot.packageName} />
        <Field label="Group" value={quote.pricing_snapshot.groupLabel} />
        <Field label="Dates" value={quote.pricing_snapshot.groupDates} />
        <Field
          label="Room preference"
          value={ROOM_PREFERENCE_LABELS[quote.room_preference]}
        />
        <Field label="Travellers" value={travellers} />
        <Field
          label="Sent"
          value={quote.sent_at ? formatDate(quote.sent_at) : "Not yet sent"}
        />
        <Field label="Valid until" value={formatDate(quote.valid_until)} />
        <Field label="Created by" value={quote.created_by_name} />
        {quote.cancelled_at && (
          <Field
            label="Cancelled"
            value={[formatDate(quote.cancelled_at), quote.rejection_reason]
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
  const hasDiscount = quote.discount_amount > 0;

  return (
    <div className={UI_STACK.page}>
      <KpiRow columns={3}>
        <KpiCard
          icon={<DollarSign className={UI_ICON.mdMuted} />}
          title="Total"
          value={formatExactLKR(quote.total_lkr)}
          desc={
            hasDiscount
              ? `After ${formatExactLKR(quote.discount_amount)} discount`
              : "No discount applied"
          }
        />
        <KpiCard icon={<PiggyBank className={UI_ICON.mdMuted} />} title="Deposit" value={formatExactLKR(quote.deposit_lkr)} />
        <KpiCard
          icon={<Tag className={UI_ICON.mdMuted} />}
          title="Price per person"
          value={
            quote.price_per_person !== null
              ? formatExactLKR(quote.price_per_person)
              : "—"
          }
        />
      </KpiRow>

      {hasDiscount && (
        <DetailSection title="Discount">
          <FieldGrid>
            <Field
              label="Amount"
              value={formatExactLKR(quote.discount_amount)}
            />
            <Field label="Reason" value={quote.discount_reason} />
            <Field label="Approved by" value={quote.discount_approved_by} />
          </FieldGrid>
        </DetailSection>
      )}

      {(quote.inclusions.length > 0 || quote.exclusions.length > 0) && (
        <DetailSection title="What's Covered">
          <div className="grid gap-4 sm:grid-cols-2">
            <LineList title="Inclusions" lines={quote.inclusions} />
            <LineList title="Exclusions" lines={quote.exclusions} />
          </div>
        </DetailSection>
      )}

      {canExtend && (
        <DetailSection
          title="Validity"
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
                  Extend +{days} days
                </Button>
              ))}
            </div>
          }
        >
          <p className={UI_TEXT.bodyMuted}>
            Valid until {formatDate(quote.valid_until)}.
          </p>
        </DetailSection>
      )}
    </div>
  );
}

export function QuotePaymentPlanTab({ quote }: { quote: LeadQuoteRow }) {
  return (
    <DetailSection title="Payment Plan">
      {quote.payment_milestones.length === 0 ? (
        <EmptyState
          title="No instalment schedule on this quote"
          description="This quote was sent with only a total and deposit — converting it will use the departure group's own payment schedule."
        />
      ) : (
        <RowList>
          {quote.payment_milestones.map((milestone, index) => (
            <Row
              key={index}
              title={milestone.label}
              meta={
                milestone.dueDate
                  ? formatDate(milestone.dueDate)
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
  return (
    <DetailSection title="Activity">
      {activity.length === 0 ? (
        <EmptyState
          title="No activity yet"
          description="Changes to this lead and its quotes will be listed here."
        />
      ) : (
        <RowList>
          {activity.map((entry) => (
            <Row
              key={entry.id}
              title={entry.message}
              meta={`${entry.actor_name} · ${formatDate(entry.created_at)}`}
            />
          ))}
        </RowList>
      )}
    </DetailSection>
  );
}
