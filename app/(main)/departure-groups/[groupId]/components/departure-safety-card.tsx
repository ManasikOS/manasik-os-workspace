import { useLocale } from "next-intl";
import { useDataLabel } from "@/lib/i18n/use-data-label";
import Link from "next/link";

import SectionHeading from "@/components/shared/section-heading";
import { Card } from "@/components/ui/card";
import { ToneBadge } from "@/components/ui/tone-badge";
import { UI_ROW, UI_STACK, UI_TEXT } from "@/design-tokens";
import type { GroupFinancialSafety } from "@/lib/data/finance/group-safety";
import type { DepartureFinancialSafetyStatus } from "@/lib/finance/departure-financial-safety";
import { TONE_TEXT, type Tone } from "@/lib/ui/tone";

import { formatDate, formatExactCurrency } from "../../utils";

const STATUS: Record<DepartureFinancialSafetyStatus, { label: string; tone: Tone }> = {
  HEALTHY: { label: "Healthy", tone: "success" },
  ATTENTION: { label: "Needs attention", tone: "warning" },
  CRITICAL: { label: "Critical", tone: "danger" },
  INSUFFICIENT_DATA: { label: "Not enough data", tone: "neutral" },
};

const FINANCE_LINKS = [
  { label: "Receivables", href: "/finance?view=receivables&subview=balances" },
  { label: "Supplier payables", href: "/finance?view=payables" },
  { label: "Departure P&L", href: "/finance?view=departure-pnl" },
];

export default function DepartureSafetyCard({ safety }: { safety: GroupFinancialSafety }) {
  const locale = useLocale();
  const say = useDataLabel();
  const { result, supplierDue } = safety;
  if (!result) return null;
  const { currency, cashGap, payableTiming, collectionCoverage } = result;
  const money = (amount: number) => (currency ? formatExactCurrency(amount, currency) : "—");

  return (
    <Card className="gap-4">
      <SectionHeading
        title={say("Departure safety")}
        act={<ToneBadge tone={STATUS[result.status].tone} label={say(STATUS[result.status].label)} />}
      />
      {result.explanations.length > 0 && (
        <ul className={UI_STACK.xs}>
          {result.explanations.map((item) => (
            <li key={item.code} className={UI_TEXT.meta}>{item.message}</li>
          ))}
        </ul>
      )}

      <dl className="grid gap-3 sm:grid-cols-3">
        <div>
          <dt className={UI_TEXT.caption}>{say("Projected shortfall")}</dt>
          <dd className={`${UI_TEXT.figure} ${cashGap && cashGap.amount > 0 ? TONE_TEXT.danger : ""}`}>
            {cashGap ? (cashGap.amount > 0 ? money(cashGap.amount) : say("None")) : say("Not calculated")}
          </dd>
          <dd className={UI_TEXT.caption}>{say("Collections against supplier amounts due by departure")}</dd>
        </div>
        <div>
          <dt className={UI_TEXT.caption}>{say("Supplier due before departure")}</dt>
          <dd className={UI_TEXT.figure}>{!payableTiming ? say("Not calculated") : Number(payableTiming.dueBeforeDeparture) === 0 ? say("None") : money(payableTiming.dueBeforeDeparture)}</dd>
        </div>
        <div>
          <dt className={UI_TEXT.caption}>{say("Still to collect")}</dt>
          <dd className={UI_TEXT.figure}>{!collectionCoverage ? say("Not calculated") : Number(collectionCoverage.outstanding) === 0 ? say("None") : money(collectionCoverage.outstanding)}</dd>
        </div>
      </dl>

      <div>
        <p className={`${UI_TEXT.labelMuted} mb-1`}>{say("Supplier due dates")}</p>
        {supplierDue.length === 0 ? (
          <p className={UI_TEXT.meta}>{say("No unpaid supplier commitments are recorded.")}</p>
        ) : (
          <ul className="max-h-40 overflow-y-auto">
            {supplierDue.map((row) => (
              <li key={row.id} className={`${UI_ROW.split} border-b py-1.5 text-xs last:border-0`}>
                <span className="min-w-0 truncate">{row.supplier}</span>
                <span className="shrink-0 tabular-nums text-muted-foreground">
                  {row.dueAt ? formatDate(row.dueAt, locale) : say("No due date")} · {formatExactCurrency(row.amount, row.currency)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <p className={`${UI_TEXT.meta} flex flex-wrap gap-x-4 gap-y-1`}>
        <span>{say("Open in Finance:")}</span>
        {FINANCE_LINKS.map((link) => (
          <Link key={link.href} href={link.href} className="font-medium text-primary hover:underline">
            {say(link.label)}
          </Link>
        ))}
      </p>
    </Card>
  );
}
