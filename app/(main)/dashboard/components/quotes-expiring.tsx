import { useTranslations } from "next-intl";
import Link from "next/link";

import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { EmptyState } from "@/components/ui/tone-badge";
import { UI_TABLE, UI_TEXT } from "@/design-tokens";
import type { QuotePipelineData } from "@/lib/types/dashboard";
import { cn } from "@/lib/utils";

import DashboardCard from "./dashboard-card";

/** Quotes about to lapse, with how many are still waiting on a reply. */
export default function QuotesExpiring({ data }: { data: QuotePipelineData }) {
  const t = useTranslations("dashboard.quotes");
  return (
    <DashboardCard title={t("title")} description={t("description", { count: data.counts.awaitingReply })} href="/quotes">
      {data.expiring.length === 0 ? (
        <EmptyState title={t("none")} description={t("noneDescription")} />
      ) : (
        <Table>
          <TableHeader>
            <TableRow className={UI_TABLE.headerRow}>
              <TableHead className={UI_TABLE.headCompact}>{t("quote")}</TableHead>
              <TableHead className={UI_TABLE.headCompact}>{t("expiresIn")}</TableHead>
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
                  {t("days", { count: quote.daysLeft })}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </DashboardCard>
  );
}
