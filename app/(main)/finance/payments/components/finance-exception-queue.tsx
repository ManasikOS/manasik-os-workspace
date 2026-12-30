"use client";

import Link from "next/link";
import { useState } from "react";

import SectionHeading from "@/components/shared/section-heading";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/tone-badge";
import type { FinanceExceptionItem } from "@/lib/finance/finance-exception-projection";

import { formatExactCurrency } from "../utils";

/** Reasons beyond the one the item's title already states. */
const EXTRA_REASON_LABEL: Record<string, string> = {
  MULTIPLE_OVERDUE_MILESTONES: "Several instalments overdue",
  OVERDUE_DATE_UNAVAILABLE: "Due date needs checking",
};

const VISIBLE = 6;

/** The source-linked queue that drives Finance follow-up, most urgent first. */
export default function FinanceExceptionQueue({ items }: { items: FinanceExceptionItem[] }) {
  const [showAll, setShowAll] = useState(false);

  return (
    <Card className="gap-3">
      <SectionHeading
        title="Needs attention"
        description={items.length ? `${items.length} to follow up, most urgent first` : undefined}
      />
      {items.length === 0 ? (
        <EmptyState
          title="Nothing needs follow-up"
          description="Overdue payments, refund approvals and supplier disputes appear here."
        />
      ) : (
        <ul className="divide-y divide-border">
          {(showAll ? items : items.slice(0, VISIBLE)).map((item) => {
            const extra = item.reasonCodes.flatMap((code) => EXTRA_REASON_LABEL[code] ?? []);
            return (
              <li key={item.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-foreground">{item.title}</p>
                  <p className="text-xs text-muted-foreground">{[item.description, ...extra].join(" · ")}</p>
                </div>
                <div className="flex items-center justify-between gap-3 sm:shrink-0">
                  {item.amount !== null && (
                    <span className="text-sm tabular-nums text-foreground">
                      {formatExactCurrency(item.amount, item.currency)}
                    </span>
                  )}
                  <Button size="sm" variant="outline" nativeButton={false} render={<Link href={item.href} />}>
                    {item.actionLabel}
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {items.length > VISIBLE && (
        <Button variant="outline_without_border" size="sm" aria-expanded={showAll} onClick={() => setShowAll(!showAll)}>
          {showAll ? "Show fewer" : `Show all ${items.length}`}
        </Button>
      )}
    </Card>
  );
}
