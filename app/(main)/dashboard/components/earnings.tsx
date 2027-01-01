import { formatCurrency, formatDate, formatExactCurrency } from "@/app/(main)/departure-groups/utils";
import { KpiCard, KpiRow } from "@/components/data-table/kpi-card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { EmptyState, ToneBadge } from "@/components/ui/tone-badge";
import {
  PAY_RUN_STATUS_LABELS,
  PAY_RUN_STATUS_TONE,
  monthLabel,
  type GuideEarnings,
} from "@/lib/data/payroll/payroll";

import DashboardCard from "./dashboard-card";

/** The signed-in guide's own pay: what has been paid, what is due, and each trip's fee. */
export default function Earnings({ data, currency }: { data: GuideEarnings; currency: string }) {
  return (
    <DashboardCard title="Earnings" description="Your trip fees and payslips">
      <KpiRow columns={3}>
        <KpiCard title="Paid this year" value={formatCurrency(data.paidThisYear, currency)} />
        <KpiCard title="Trip fees not yet paid" value={formatCurrency(data.feesDue, currency)} />
        <KpiCard title="Monthly salary" value={formatCurrency(data.monthlySalary, currency)} />
      </KpiRow>

      {data.fees.length === 0 ? (
        <EmptyState title="No trip fees yet" description="A fee appears here once HR sets it for a trip." />
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Trip</TableHead>
              <TableHead className="hidden sm:table-cell">Returns</TableHead>
              <TableHead>Fee</TableHead>
              <TableHead>Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.fees.slice(0, 6).map((fee) => (
              <TableRow key={fee.departureGroupId}>
                <TableCell className="whitespace-normal">
                  {fee.groupName}
                  <span className="block text-xs text-muted-foreground sm:hidden">{formatDate(fee.returnDate)}</span>
                </TableCell>
                <TableCell className="hidden sm:table-cell">{formatDate(fee.returnDate)}</TableCell>
                <TableCell className="tabular-nums">{formatExactCurrency(fee.amount ?? 0, fee.currency)}</TableCell>
                <TableCell>
                  {fee.runStatus && fee.runStatus !== "DRAFT" ? (
                    <ToneBadge tone={PAY_RUN_STATUS_TONE[fee.runStatus]} label={PAY_RUN_STATUS_LABELS[fee.runStatus]} />
                  ) : (
                    <ToneBadge tone="neutral" label="Not yet paid" />
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}

      {data.payslips.length > 0 && (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Payslip</TableHead>
              <TableHead className="hidden sm:table-cell">Paid on</TableHead>
              <TableHead>Net pay</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.payslips.slice(0, 6).map((slip) => (
              <TableRow key={slip.runId}>
                <TableCell className="whitespace-normal">
                  {monthLabel(slip.periodMonth)}
                  <span className="block text-xs text-muted-foreground sm:hidden">{formatDate(slip.paidOn)}</span>
                </TableCell>
                <TableCell className="hidden sm:table-cell">{formatDate(slip.paidOn)}</TableCell>
                <TableCell className="tabular-nums">{formatExactCurrency(slip.total, slip.currency)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </DashboardCard>
  );
}
