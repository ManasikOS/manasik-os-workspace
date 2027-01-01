import { useTranslations } from "next-intl";
import Link from "next/link";

import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { EmptyState, ToneBadge } from "@/components/ui/tone-badge";
import { UI_TABLE, UI_TEXT } from "@/design-tokens";
import type { SupplierPayablesData } from "@/lib/types/dashboard";
import { cn } from "@/lib/utils";

import DashboardCard from "./dashboard-card";

const amount = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });

/** Suppliers to pay, soonest first. Each amount stays in its own currency. */
export default function SupplierPayables({ data }: { data: SupplierPayablesData }) {
  const t = useTranslations("dashboard.suppliers");
  return (
    <DashboardCard title={t("title")} description={t("description")} href="/suppliers">
      {data.suppliers.length === 0 ? (
        <EmptyState title={t("none")} description={t("noneDescription")} />
      ) : (
        <Table>
          <TableHeader>
            <TableRow className={UI_TABLE.headerRow}>
              <TableHead className={UI_TABLE.headCompact}>{t("supplier")}</TableHead>
              <TableHead className={UI_TABLE.headCompact}>{t("amount")}</TableHead>
              <TableHead className={UI_TABLE.headCompact}>{t("due")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody className={UI_TABLE.body}>
            {data.suppliers.map((supplier) => (
              <TableRow key={supplier.supplierId}>
                <TableCell className={UI_TABLE.cellCompact}>
                  <Link href={`/suppliers/${supplier.supplierId}`} className={cn(UI_TEXT.label, "hover:underline")}>
                    {supplier.name}
                  </Link>
                </TableCell>
                <TableCell className={cn(UI_TABLE.cellCompact, UI_TEXT.figure)}>
                  {supplier.currency} {amount.format(supplier.outstandingAmount)}
                </TableCell>
                <TableCell className={UI_TABLE.cellCompact}>
                  <ToneBadge
                    tone={supplier.overdue ? "danger" : "warning"}
                    label={supplier.overdue ? t("overdue") : t("inDays", { count: supplier.daysUntilDue })}
                  />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </DashboardCard>
  );
}
