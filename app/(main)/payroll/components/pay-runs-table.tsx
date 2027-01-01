import Link from "next/link";

import { formatDate, formatExactCurrency } from "@/app/(main)/departure-groups/utils";
import { TableCell, TableRow } from "@/components/ui/table";
import { EmptyState, ToneBadge } from "@/components/ui/tone-badge";
import {
  PAY_RUN_STATUS_LABELS,
  PAY_RUN_STATUS_TONE,
  monthLabel,
  netTotal,
  type PayRun,
} from "@/lib/data/payroll/payroll";

import { PayrollTable } from "./payroll-table";

/** Pay runs, newest month first. Shared by Payroll, Finance and the HR dashboard. */
export function PayRunsTable({ runs }: { runs: PayRun[] }) {
  if (runs.length === 0) {
    return <EmptyState title="No pay runs yet" description="HR creates one for each month of salaries." />;
  }
  return (
    <PayrollTable columns={["Month", "People", "Net Pay", "Status", "Paid On"]}>
      {runs.map((run) => (
        <TableRow key={run.id} className="hover:bg-muted/50">
          <TableCell className="px-4 py-3 text-sm">
            <Link href={`/payroll/${run.id}`} className="font-medium text-foreground hover:underline">
              {monthLabel(run.periodMonth)}
            </Link>
          </TableCell>
          <TableCell className="px-4 py-3 text-sm tabular-nums">{new Set(run.lines.map((l) => l.staffId)).size}</TableCell>
          <TableCell className="px-4 py-3 text-sm tabular-nums">
            {formatExactCurrency(netTotal(run.lines), run.currency)}
          </TableCell>
          <TableCell className="px-4 py-3">
            <ToneBadge tone={PAY_RUN_STATUS_TONE[run.status]} label={PAY_RUN_STATUS_LABELS[run.status]} />
          </TableCell>
          <TableCell className="px-4 py-3 text-xs text-muted-foreground">
            {run.paidOn ? formatDate(run.paidOn) : "-"}
          </TableCell>
        </TableRow>
      ))}
    </PayrollTable>
  );
}
