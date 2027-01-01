import Link from "next/link";

import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { EmptyState } from "@/components/ui/tone-badge";
import { UI_TABLE, UI_TEXT } from "@/design-tokens";
import type { QuotePipelineData } from "@/lib/types/dashboard";
import { cn } from "@/lib/utils";

import DashboardCard from "./dashboard-card";

/** Quotes about to lapse, with how many are still waiting on a reply. */
export default function QuotesExpiring({ data }: { data: QuotePipelineData }) {
  return (
    <DashboardCard title="Quotes expiring soon" description={`${data.counts.awaitingReply} awaiting reply, as of now`} href="/quotes">
      {data.expiring.length === 0 ? (
        <EmptyState title="Nothing expiring" description="No sent quote is close to lapsing." />
      ) : (
        <Table>
          <TableHeader>
            <TableRow className={UI_TABLE.headerRow}>
              <TableHead className={UI_TABLE.headCompact}>Quote</TableHead>
              <TableHead className={UI_TABLE.headCompact}>Expires in</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody className={UI_TABLE.body}>
            {data.expiring.map((quote) => (
              <TableRow key={quote.quoteId}>
                <TableCell className={UI_TABLE.cellCompact}>
                  <Link href={`/quotes/${quote.quoteId}`} className={cn(UI_TEXT.label, "hover:underline")}>
                    {quote.reference}
                  </Link>
                </TableCell>
                <TableCell className={cn(UI_TABLE.cellCompact, UI_TEXT.number)}>
                  {quote.daysLeft} day{quote.daysLeft === 1 ? "" : "s"}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </DashboardCard>
  );
}
