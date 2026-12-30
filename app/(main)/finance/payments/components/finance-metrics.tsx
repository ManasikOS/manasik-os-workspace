"use client";

import { KpiCard } from "@/components/data-table/kpi-card";

import { largestCurrencyDue, type FinanceKpis } from "@/lib/data/finance/finance";
import { SUPPLIER_PAYABLE_WINDOW_DAYS } from "@/lib/data/finance/finance-copy";
import type { FinanceCapabilities, FinanceTabId } from "@/lib/access/finance-access";
import { formatExactCurrency } from "../utils";

interface FinanceMetricsProps {
  kpis: FinanceKpis;
  onOpen: (tab: FinanceTabId) => void;
  can: FinanceCapabilities;
}

/** The largest currency is the headline and the rest are listed under it: currencies are never added together. */
function money(totals: Record<string, number>) {
  const { currency } = largestCurrencyDue(totals);
  const others = Object.entries(totals).filter(([code]) => code !== currency);
  return {
    value: formatExactCurrency(currency ? totals[currency] : 0, currency ?? "LKR"),
    others: others.length ? `plus ${others.map(([code, amount]) => formatExactCurrency(amount, code)).join(", ")}` : null,
  };
}

const count = (n: number, noun: string) => `${n} ${noun}${n === 1 ? "" : "s"}`;
const join = (...parts: (string | null)[]) => parts.filter(Boolean).join(" · ");

export default function FinanceMetrics({ kpis, onOpen, can }: FinanceMetricsProps) {
  const collected = money(kpis.collectedThisMonthByCurrency);
  const outstanding = money(kpis.outstandingReceivablesByCurrency);
  const overdue = money(kpis.overdueAmountByCurrency);
  const payables = money(kpis.supplierPayablesDueByCurrency);
  const refunds = money(kpis.refundsPendingByCurrency);

  // Flex, so a role with 4 or 5 tiles never leaves a hole in the last row.
  return (
    <div className="flex flex-wrap gap-4 *:flex-1 *:basis-72">
      {can.viewLedger && (
        <KpiCard
          title="Collected this month"
          value={collected.value}
          desc={join("Payments less refunds", collected.others)}
          onSelect={() => onOpen("payments")}
        />
      )}
      <KpiCard
        title="Owed by customers"
        value={outstanding.value}
        desc={join(count(kpis.outstandingReceivablesCount, "booking"), outstanding.others)}
        onSelect={() => onOpen("receivables")}
      />
      <KpiCard
        title="Overdue from customers"
        value={overdue.value}
        desc={
          <span className={kpis.overdueCount > 0 ? "text-destructive" : undefined}>
            {join(count(kpis.overdueCount, "booking"), overdue.others)}
          </span>
        }
        onSelect={() => onOpen("receivables")}
      />
      {can.viewSupplierPayables && (
        <KpiCard
          title="Owed to suppliers"
          value={payables.value}
          desc={join(`Overdue or due in ${SUPPLIER_PAYABLE_WINDOW_DAYS} days`, payables.others)}
          onSelect={() => onOpen("supplier-payables")}
        />
      )}
      {can.viewRefunds && (
        <KpiCard
          title="Refunds pending"
          value={refunds.value}
          desc={join(count(kpis.refundsPendingCount, "request"), refunds.others)}
          onSelect={() => onOpen("refunds")}
        />
      )}
    </div>
  );
}
