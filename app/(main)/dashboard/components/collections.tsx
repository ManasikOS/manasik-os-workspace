"use client";

import { useTranslations } from "next-intl";
import { UI_ICON, UI_TABLE, UI_TEXT } from "@/design-tokens";
import Link from "next/link";
import { useState } from "react";
import { Bell } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { EmptyState } from "@/components/ui/tone-badge";
import type { CollectionRecord, DashboardData } from "@/lib/types/dashboard";

import { TONE_BAR, TONE_TEXT } from "@/lib/ui/tone";
import { cn } from "@/lib/utils";

import DashboardCard from "./dashboard-card";
import PaymentReminderDialog from "./payment-reminder-dialog";

/** How much is late and who to chase, with the reminder one click away. */
export default function Collections({
  collections,
}: {
  collections: NonNullable<DashboardData["collections"]>;
}) {
  const t = useTranslations("dashboard.collections");
  const [record, setRecord] = useState<CollectionRecord | null>(null);
  const [open, setOpen] = useState(false);

  const figures = [
    { label: t("overdueNow"), value: collections.overdue, tone: TONE_TEXT.danger },
    { label: t("due7"), value: collections.due7Days, tone: "" },
    { label: t("refunds"), value: String(collections.pendingRefundsCount), tone: "" },
  ];

  const remind = (row: CollectionRecord) => (
    <Button
      variant="outline"
      size="xs"
      className="sm:w-44"
      onClick={() => {
        setRecord(row);
        setOpen(true);
      }}
    >
      <Bell className={UI_ICON.xs} />
      {t("draft")}
    </Button>
  );

  /** A status dot, then the date and the status in words. */
  const due = (row: CollectionRecord) => (
    <span className={cn(UI_TEXT.meta, "flex items-center gap-1.5 whitespace-nowrap tabular-nums")}>
      <span aria-hidden className={cn("size-1.5 shrink-0 rounded-full", TONE_BAR[row.severity === "critical" ? "danger" : "warning"])} />
      {row.dueDate} · {row.statusLabel}
    </span>
  );

  return (
    <DashboardCard title={t("title")} description={t("description")} href="/finance?view=receivables&subview=balances" hrefLabel={t("open")}>
      <dl className="grid grid-cols-3 divide-x divide-border/60 border-y border-border/60">
        {figures.map((figure) => (
          <div key={figure.label} className="flex min-w-0 flex-col justify-between gap-1 px-3 py-2 first:ps-0">
            <dt className={UI_TEXT.meta}>{figure.label}</dt>
            <dd className={cn(UI_TEXT.emphasis, "tabular-nums wrap-anywhere", figure.tone)}>{figure.value}</dd>
          </div>
        ))}
      </dl>

      {collections.records.length === 0 ? (
        <EmptyState title={t("none")} description={t("noneDescription")} />
      ) : (
        <Table>
          <TableHeader>
            <TableRow className={UI_TABLE.headerRow}>
              <TableHead className={UI_TABLE.headCompact}>{t("booking")}</TableHead>
              <TableHead className={UI_TABLE.headCompact}>{t("amount")}</TableHead>
              <TableHead className={cn(UI_TABLE.headCompact, "hidden sm:table-cell")}>{t("due")}</TableHead>
              <TableHead className={cn(UI_TABLE.headCompact, "hidden text-end sm:table-cell")}>{t("next")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody className={UI_TABLE.body}>
            {collections.records.map((row) => (
              <TableRow key={row.id}>
                <TableCell className={cn(UI_TABLE.cellCompact, "whitespace-normal")}>
                  <Link href={`/finance/record/${row.id}`} className={cn(UI_TEXT.label, "hover:underline")}>
                    {row.pilgrimName}
                  </Link>
                  <span className={cn(UI_TEXT.meta, "block")}>{row.groupName}</span>
                </TableCell>
                <TableCell className={cn(UI_TABLE.cellCompact, UI_TEXT.figure, "tabular-nums")}>
                  {row.amount}
                  {row.remaining && <span className={cn(UI_TEXT.meta, "block")}>{t("remaining", { amount: row.remaining })}</span>}
                  <span className="mt-1 flex flex-col items-start gap-1 sm:hidden">
                    {due(row)}
                    {remind(row)}
                  </span>
                </TableCell>
                <TableCell className={cn(UI_TABLE.cellCompact, "hidden sm:table-cell")}>
                  {due(row)}
                </TableCell>
                <TableCell className={cn(UI_TABLE.cellCompact, "hidden text-end sm:table-cell")}>
                  {remind(row)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}

      <PaymentReminderDialog open={open} onOpenChange={setOpen} record={record} />
    </DashboardCard>
  );
}
