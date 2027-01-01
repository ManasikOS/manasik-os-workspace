import { useTranslations } from "next-intl";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { EmptyState } from "@/components/ui/tone-badge";
import { UI_TABLE, UI_TEXT } from "@/design-tokens";
import type { AttentionItem } from "@/lib/types/dashboard";
import { TONE_TEXT } from "@/lib/ui/tone";
import { cn } from "@/lib/utils";

import DashboardCard from "./dashboard-card";

const action = (row: AttentionItem) => (
  <Button variant="outline" size="xs" className="w-44" nativeButton={false} render={<Link href={row.href} />}>
    {row.action}
  </Button>
);

/** The exceptions to clear: record, problem, deadline, owner and the next action. */
export default function AttentionRail({ rows }: { rows: AttentionItem[] }) {
  const t = useTranslations("dashboard");
  return (
    <DashboardCard title={t("attention.title")} description={t("attention.description")} href="/departure-groups?view=needs-attention">
      {rows.length === 0 ? (
        <EmptyState title={t("attention.clear")} description={t("attention.clearDescription")} />
      ) : (
        <Table>
          <TableHeader>
            <TableRow className={UI_TABLE.headerRow}>
              <TableHead className={UI_TABLE.headCompact}>{t("attention.record")}</TableHead>
              <TableHead className={cn(UI_TABLE.headCompact, "hidden sm:table-cell")}>{t("attention.deadline")}</TableHead>
              <TableHead className={cn(UI_TABLE.headCompact, "hidden sm:table-cell")}>{t("attention.owner")}</TableHead>
              <TableHead className={cn(UI_TABLE.headCompact, "hidden text-end sm:table-cell")}>{t("attention.next")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody className={UI_TABLE.body}>
            {rows.map((row) => (
              <TableRow key={row.id}>
                <TableCell className={cn(UI_TABLE.cellCompact, "whitespace-normal sm:min-w-48")}>
                  <span className={cn(UI_TEXT.bodyStrong, "block")}>{row.record}</span>
                  <span className={UI_TEXT.meta}>
                    {row.problem}
                    {row.more > 0 && ` · ${t("more", { count: row.more })}`}
                  </span>
                  <span className="mt-1 flex flex-col items-start gap-1 sm:hidden">
                    {row.deadline && (
                      <span className={UI_TEXT.meta}>
                        {row.deadline} · {row.owner ?? t("noOwner")}
                      </span>
                    )}
                    {action(row)}
                  </span>
                </TableCell>
                <TableCell className={cn(UI_TABLE.cellCompact, "hidden text-xs sm:table-cell", TONE_TEXT[row.tone])}>{row.deadline ?? "—"}</TableCell>
                <TableCell className={cn(UI_TABLE.cellCompact, UI_TEXT.meta, "hidden sm:table-cell")}>{row.owner ?? (row.deadline ? t("noOwner") : "—")}</TableCell>
                <TableCell className={cn(UI_TABLE.cellCompact, "hidden text-end sm:table-cell")}>
                  {action(row)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </DashboardCard>
  );
}
