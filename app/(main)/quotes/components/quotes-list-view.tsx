"use client";

import { useMemo, useState } from "react";
import { useProgressRouter as useRouter } from "@/hooks/use-progress-router";

import {
  Tabs,
  TabsList,
  TabsTrigger,
} from "@/components/animate-ui/components/animate/tabs";
import { DataTable } from "@/components/data-table/data-table";
import { KpiCard, KpiRow } from "@/components/data-table/kpi-card";
import PageHeader from "@/components/shared/page-header";
import SectionHeading from "@/components/shared/section-heading";
import { toast } from "@/components/ui/toast";
import { UI_ICON, UI_ROW, UI_TEXT } from "@/design-tokens";
import {
  CircleCheck,
  Percent,
  Send,
  TriangleAlert,
} from "lucide-react";

import { updateQuoteStatusFromDetailAction } from "@/app/(main)/quotes/[quoteId]/actions";
import type { QuoteStatus } from "@/lib/copilot/sales/types";
import {
  QUOTE_STATUS_LABEL as STATUS_LABELS,
  OPEN_QUOTE_STATUSES,
} from "@/lib/quotes/status";
import { isQuoteExpiringSoon } from "@/lib/quotes/pipeline";
import { TONE_TEXT } from "@/lib/ui/tone";
import { cn } from "@/lib/utils";

import { buildQuoteColumns } from "./quotes-columns";

export interface QuoteListRow {
  id: string;
  leadId: string;
  reference: string;
  contactName: string;
  contactPhone: string;
  status: QuoteStatus;
  packageName: string;
  groupLabel: string | null;
  adults: number;
  children: number;
  totalLkr: number;
  depositLkr: number;
  currency: string;
  validUntil: string;
  sentAt: string | null;
  createdAt: string;
  createdByName: string;
}

type StatusFilter = "OPEN" | QuoteStatus | "ALL";

const STATUS_FILTERS: readonly StatusFilter[] = [
  "OPEN",
  "DRAFT",
  "PENDING_APPROVAL",
  "SENT",
  "VIEWED",
  "ACCEPTED",
  "DECLINED",
  "EXPIRED",
  "SUPERSEDED",
  "CANCELLED",
  "ALL",
];

function filterLabel(filter: StatusFilter): string {
  if (filter === "OPEN") return "Open";
  if (filter === "ALL") return "All";
  return STATUS_LABELS[filter];
}

interface QuotesListViewProps {
  quotes: QuoteListRow[];
  canManage: boolean;
}

export default function QuotesListView({
  quotes,
  canManage,
}: QuotesListViewProps) {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<StatusFilter>("OPEN");
  const [now] = useState(() => Date.now());

  const isExpiringSoon = (q: QuoteListRow) => isQuoteExpiringSoon(q, now);

  const filtered = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return quotes.filter((q) => {
      if (status === "OPEN" && !OPEN_QUOTE_STATUSES.includes(q.status))
        return false;
      if (status !== "OPEN" && status !== "ALL" && q.status !== status)
        return false;
      if (!needle) return true;
      return [q.reference, q.contactName, q.packageName, q.groupLabel ?? ""]
        .join(" ")
        .toLowerCase()
        .includes(needle);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quotes, search, status, now]);

  const sentCount = quotes.filter((q) => q.status === "SENT").length;
  const acceptedCount = quotes.filter((q) => q.status === "ACCEPTED").length;
  const expiringSoonCount = quotes.filter(isExpiringSoon).length;
  const conversionRate =
    quotes.length > 0 ? Math.round((acceptedCount / quotes.length) * 100) : 0;

  const decide = async (quote: QuoteListRow, next: QuoteStatus) => {
    const result = await updateQuoteStatusFromDetailAction({
      quoteId: quote.id,
      status: next,
    });
    if (!result.ok) {
      toast.add({ title: "Could not update quote", description: result.error });
      return;
    }
    toast.add({ title: `Quote marked ${STATUS_LABELS[next].toLowerCase()}` });
  };

  const columns = useMemo(
    () => buildQuoteColumns({ canManage, now, onDecide: decide }),
    [canManage, now],
  );

  return (
    <div className="mx-auto flex w-full flex-col gap-8 pb-10">
      <PageHeader
        title="Quotes"
        breadcrumb={[
          { title: "Home", link: "/dashboard" },
          { title: "Quotes", link: "/quotes" },
        ]}
        subTitle="Every quote across every lead. Quotes are still drafted and sent from each lead's own Send Quote sheet."
        action={null}
      />

      <KpiRow>
        <KpiCard
          title="Sent"
          value={String(sentCount)}
          icon={<Send className={UI_ICON.mdMuted} />}
          desc="Awaiting a customer decision"
        />
        <KpiCard
          title="Accepted"
          value={String(acceptedCount)}
          icon={<CircleCheck className={UI_ICON.mdMuted} />}
          desc={`of ${quotes.length} quote${quotes.length === 1 ? "" : "s"} in total`}
        />
        <KpiCard
          title="Expiring within 2 days"
          value={String(expiringSoonCount)}
          icon={<TriangleAlert className={cn(UI_ICON.md, TONE_TEXT.warning)} />}
          desc={
            expiringSoonCount > 0 ? (
              <span className={cn(UI_ROW.tight, TONE_TEXT.warning)}>
                Follow up before these lapse
              </span>
            ) : (
              "Nothing about to lapse"
            )
          }
        />
        <KpiCard
          title="Accept rate"
          value={`${conversionRate}%`}
          icon={<Percent className={UI_ICON.mdMuted} />}
          desc="Accepted out of all quotes"
        />
      </KpiRow>

      <Tabs
        value={status}
        onValueChange={(value) => setStatus(value as StatusFilter)}
      >
        <TabsList mdShadow className="w-full">
          {STATUS_FILTERS.map((key) => (
            <TabsTrigger key={key} value={key}>
              {filterLabel(key)}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      <DataTable<QuoteListRow>
        heading={
          <div className="flex items-end justify-between">
            <SectionHeading title={`${filterLabel(status)} quotes`} />
            <span className={`${UI_TEXT.meta} min-w-fit`}>
              {filtered.length} quote{filtered.length === 1 ? "" : "s"}
            </span>
          </div>
        }
        columns={columns}
        data={filtered}
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search reference, contact, or package..."
        emptyMessage={
          quotes.length
            ? "No quotes match this search or filter."
            : "No quotes yet. Send one from a lead's Send Quote sheet."
        }
        onRowClick={(quote) => router.push(`/quotes/${quote.id}`)}
        getRowId={(quote) => quote.id}
        resetPageToken={`${status}|${search}`}
        rowsAreButtons
        rowAriaLabel={(quote) => `Open quote ${quote.reference}`}
      />
    </div>
  );
}
