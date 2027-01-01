import type { ColumnDef } from "@tanstack/react-table";

import { header } from "@/components/data-table/sortable-header";
import { Button } from "@/components/ui/button";
import { ToneBadge } from "@/components/ui/tone-badge";
import { UI_ROW, UI_TEXT } from "@/design-tokens";
import type { QuoteStatus } from "@/lib/copilot/sales/types";
import { isQuoteExpiringSoon } from "@/lib/quotes/pipeline";
import { QUOTE_STATUS_LABEL, QUOTE_STATUS_TONE } from "@/lib/quotes/status";
import { TONE_TEXT } from "@/lib/ui/tone";
import { cn } from "@/lib/utils";

import {
  formatDate,
  formatExactCurrency,
} from "@/app/(main)/departure-groups/utils";

import type { QuoteListRow } from "./quotes-list-view";

export function buildQuoteColumns({
  canManage,
  now,
  onDecide,
  say,
  locale,
}: {
  say: (text: string) => string;
  locale: string;
  canManage: boolean;
  now: number;
  onDecide: (quote: QuoteListRow, next: QuoteStatus) => void;
}): ColumnDef<QuoteListRow>[] {
  const actionColumns: ColumnDef<QuoteListRow>[] = canManage
    ? [
        {
          id: "decision",
          header: header(say("Decision")),
          cell: ({ row }) => {
            const quote = row.original;
            if (quote.status !== "SENT" && quote.status !== "VIEWED") {
              return null;
            }
            return (
              // The row itself opens the quote; these must not.
              <div
                className={`${UI_ROW.icon} justify-end md:justify-start`}
                onClick={(e) => e.stopPropagation()}
              >
                <Button
                  size="sm"
                  variant="outline_without_border"
                  onClick={() => onDecide(quote, "ACCEPTED")}
                >
                  {say("Accept")}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => onDecide(quote, "DECLINED")}
                >
                  {say("Reject")}
                </Button>
              </div>
            );
          },
        },
      ]
    : [];

  return [
    {
      id: "reference",
      header: header(say("Quote")),
      cell: ({ row }) => (
        <span
          className={`${UI_TEXT.bodyStrong} tracking-tight tabular-nums transition-colors group-hover:text-primary`}
        >
          {row.original.reference}
        </span>
      ),
    },
    {
      id: "lead",
      header: header(say("Lead")),
      cell: ({ row }) => (
        <div className="min-w-0">
          <p className="truncate">{row.original.contactName}</p>
          <p className={`${UI_TEXT.caption} truncate tabular-nums`}>
            {row.original.contactPhone}
          </p>
        </div>
      ),
    },
    {
      id: "package",
      header: header(say("Package / Group")),
      cell: ({ row }) => (
        <div className="min-w-0 max-w-56">
          <p className="truncate">{row.original.packageName}</p>
          {row.original.groupLabel && (
            <p className={`${UI_TEXT.caption} truncate`}>
              {row.original.groupLabel}
            </p>
          )}
        </div>
      ),
    },
    {
      id: "pax",
      header: header(say("Pax")),
      cell: ({ row }) => (
        <span className="tabular-nums">
          {row.original.adults + row.original.children}
        </span>
      ),
    },
    {
      id: "total",
      header: header(say("Total")),
      cell: ({ row }) => (
        <span className="tabular-nums">
          {formatExactCurrency(row.original.totalLkr, row.original.currency)}
        </span>
      ),
    },
    {
      id: "validUntil",
      header: header(say("Valid Until")),
      cell: ({ row }) => {
        const expiring = isQuoteExpiringSoon(row.original, now);
        return (
          <div className="min-w-0">
            <p className={cn("tabular-nums", expiring && TONE_TEXT.warning)}>
              {formatDate(row.original.validUntil, locale)}
            </p>
            {/* Said in words too: colour alone does not carry the warning. */}
            {expiring && (
              <p className={cn("text-[11px] font-medium", TONE_TEXT.warning)}>
                {say("Expiring soon")}
              </p>
            )}
          </div>
        );
      },
    },
    {
      id: "status",
      header: header(say("Status")),
      cell: ({ row }) => (
        <ToneBadge
          tone={QUOTE_STATUS_TONE[row.original.status]}
          label={QUOTE_STATUS_LABEL[row.original.status]}
        />
      ),
    },
    ...actionColumns,
  ];
}
