"use client";

import { Plus } from "lucide-react";
import { useState } from "react";

import { formatCurrency, formatDate } from "@/app/(main)/departure-groups/utils";
import { Tabs, TabsList, TabsTrigger } from "@/components/animate-ui/components/animate/tabs";
import { KpiCard, KpiRow } from "@/components/data-table/kpi-card";
import PageHeader from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { InputGroup, InputGroupAddon, InputGroupInput, InputGroupText } from "@/components/ui/input-group";
import { TableCell, TableRow } from "@/components/ui/table";
import { EmptyState, ToneBadge } from "@/components/ui/tone-badge";
import type { PayrollCapabilities } from "@/lib/access/payroll-access";
import { ROLE_LABELS, type StaffRole } from "@/lib/access/departure-groups-access";
import { colomboDayKey } from "@/lib/date";
import {
  PAY_RUN_STATUS_LABELS,
  PAY_RUN_STATUS_TONE,
  payTotals,
  type PayRun,
  type StaffPay,
  type TripFee,
} from "@/lib/data/payroll/payroll";

import { createPayRunAction, saveStaffPayAction, saveTripFeeAction } from "../actions";
import { AmountField } from "./amount-field";
import { PayRunsTable } from "./pay-runs-table";
import { PayrollTable } from "./payroll-table";
import { usePayrollAction } from "./use-payroll-action";

const TABS = ["runs", "salaries", "trips"] as const;
type PayrollTab = (typeof TABS)[number];
const TAB_LABELS: Record<PayrollTab, string> = { runs: "Pay Runs", salaries: "Salaries", trips: "Trip Fees" };

export default function PayrollView({
  runs,
  staff,
  fees,
  currency,
  can,
  showStaffTabs,
  initialTab,
}: {
  runs: PayRun[];
  staff: StaffPay[];
  fees: TripFee[];
  currency: string;
  can: PayrollCapabilities;
  showStaffTabs: boolean;
  initialTab?: string;
}) {
  const tabs = showStaffTabs ? TABS : (["runs"] as const);
  const [tab, setTab] = useState<PayrollTab>(tabs.find((t) => t === initialTab) ?? "runs");
  const [creating, setCreating] = useState(false);
  const [editingStaff, setEditingStaff] = useState<StaffPay | null>(null);
  const [editingFee, setEditingFee] = useState<TripFee | null>(null);

  const totals = payTotals(runs, currency, new Date().toISOString());
  const unpriced = fees.filter((f) => f.amount === null).length;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        breadcrumb={[
          { title: "Home", link: "/dashboard" },
          { title: "Payroll", link: "/payroll" },
        ]}
        title="Payroll"
        subTitle="Salaries and guide trip fees. HR prepares each month, Finance pays it."
        action={
          can.managePay && (
            <Button variant="secondary" onClick={() => setCreating(true)}>
              <Plus /> New Pay Run
            </Button>
          )
        }
      />

      <KpiRow columns={showStaffTabs ? 4 : 2}>
        <KpiCard
          title="Waiting for Finance"
          value={formatCurrency(totals.awaitingPayment, currency)}
          desc={`${totals.runsAwaiting} pay run${totals.runsAwaiting === 1 ? "" : "s"}`}
        />
        <KpiCard title="Paid this year" value={formatCurrency(totals.paidThisYear, currency)} />
        {showStaffTabs && (
          <>
            <KpiCard
              title="Monthly salaries"
              value={formatCurrency(staff.reduce((sum, s) => sum + s.monthlySalary, 0), currency)}
              desc={`${staff.filter((s) => s.monthlySalary > 0).length} of ${staff.length} staff`}
            />
            <KpiCard title="Trips without a fee" value={String(unpriced)} />
          </>
        )}
      </KpiRow>

      <Tabs value={tab} onValueChange={(next) => setTab(tabs.find((t) => t === next) ?? "runs")}>
        <TabsList>
          {tabs.map((t) => (
            <TabsTrigger key={t} value={t}>
              {TAB_LABELS[t]}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      {tab === "runs" && <PayRunsTable runs={runs} />}

      {tab === "salaries" && (
        <PayrollTable columns={["Name", "Role", "Monthly Salary", "Default Trip Fee", ""]}>
          {staff.map((s) => (
            <TableRow key={s.staffId} className="hover:bg-muted/50">
              <TableCell className="px-4 py-3 text-sm">{s.name}</TableCell>
              <TableCell className="px-4 py-3 text-xs text-muted-foreground">
                {ROLE_LABELS[s.role as StaffRole] ?? s.role}
              </TableCell>
              <TableCell className="px-4 py-3 text-sm tabular-nums">{formatCurrency(s.monthlySalary, currency)}</TableCell>
              <TableCell className="px-4 py-3 text-sm tabular-nums">
                {formatCurrency(s.defaultTripFee, currency)}
              </TableCell>
              <TableCell className="px-4 py-3 text-right">
                {can.managePay && (
                  <Button variant="outline" size="sm" onClick={() => setEditingStaff(s)}>
                    Set pay
                  </Button>
                )}
              </TableCell>
            </TableRow>
          ))}
        </PayrollTable>
      )}

      {tab === "trips" &&
        (fees.length === 0 ? (
          <EmptyState title="No guide assignments" description="Assign a guide to a departure group to set a trip fee." />
        ) : (
          <PayrollTable columns={["Departure Group", "Returns", "Guide", "Trip Fee", "Pay Run", ""]}>
            {fees.map((f) => (
              <TableRow key={`${f.departureGroupId}:${f.staffId}`} className="hover:bg-muted/50">
                <TableCell className="px-4 py-3 text-sm">{f.groupName}</TableCell>
                <TableCell className="px-4 py-3 text-xs text-muted-foreground">{formatDate(f.returnDate)}</TableCell>
                <TableCell className="px-4 py-3 text-sm">{f.staffName}</TableCell>
                <TableCell className="px-4 py-3 text-sm tabular-nums">
                  {f.amount === null ? <ToneBadge tone="warning" label="Not set" /> : formatCurrency(f.amount, f.currency)}
                </TableCell>
                <TableCell className="px-4 py-3">
                  {f.runStatus ? (
                    <ToneBadge tone={PAY_RUN_STATUS_TONE[f.runStatus]} label={PAY_RUN_STATUS_LABELS[f.runStatus]} />
                  ) : (
                    <span className="text-xs text-muted-foreground">Not yet</span>
                  )}
                </TableCell>
                <TableCell className="px-4 py-3 text-right">
                  {can.managePay && !f.runStatus && (
                    <Button variant="outline" size="sm" onClick={() => setEditingFee(f)}>
                      {f.amount === null ? "Set fee" : "Change"}
                    </Button>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </PayrollTable>
        ))}

      {creating && <NewRunDialog onClose={() => setCreating(false)} />}
      {editingStaff && <StaffPayDialog staff={editingStaff} currency={currency} onClose={() => setEditingStaff(null)} />}
      {editingFee && (
        <TripFeeDialog
          fee={editingFee}
          suggested={staff.find((s) => s.staffId === editingFee.staffId)?.defaultTripFee ?? 0}
          currency={currency}
          onClose={() => setEditingFee(null)}
        />
      )}
    </div>
  );
}

function NewRunDialog({ onClose }: { onClose: () => void }) {
  const { pending, perform } = usePayrollAction();
  const [month, setMonth] = useState(() => colomboDayKey(new Date()).slice(0, 7));

  return (
    <Dialog open onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="max-w-lg! gap-4">
        <DialogHeader className="gap-2">
          <DialogTitle>New Pay Run</DialogTitle>
          <DialogDescription>
            Starts with every active salary, plus unpaid trip fees for groups back by the end of the month.
          </DialogDescription>
        </DialogHeader>
        <InputGroup>
          <InputGroupAddon align="block-start">
            <InputGroupText>Month</InputGroupText>
          </InputGroupAddon>
          <InputGroupInput type="month" aria-label="Month" value={month} onChange={(e) => setMonth(e.target.value)} />
        </InputGroup>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={pending} onClick={() => perform(() => createPayRunAction(month), "Pay run created", onClose)}>
            {pending ? "Creating..." : "Create"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function StaffPayDialog({ staff, currency, onClose }: { staff: StaffPay; currency: string; onClose: () => void }) {
  const { pending, perform } = usePayrollAction();
  const [salary, setSalary] = useState<number | "">(staff.monthlySalary || "");
  const [tripFee, setTripFee] = useState<number | "">(staff.defaultTripFee || "");

  return (
    <Dialog open onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="max-w-lg! gap-4">
        <DialogHeader className="gap-2">
          <DialogTitle>Set pay</DialogTitle>
          <DialogDescription>{staff.name}</DialogDescription>
        </DialogHeader>
        <AmountField label="Monthly salary" currency={currency} value={salary} onChange={setSalary} />
        <AmountField label="Default trip fee" currency={currency} value={tripFee} onChange={setTripFee} />
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            disabled={pending}
            onClick={() =>
              perform(
                () =>
                  saveStaffPayAction({
                    staffId: staff.staffId,
                    monthlySalary: salary || 0,
                    defaultTripFee: tripFee || 0,
                  }),
                "Pay saved",
                onClose,
              )
            }
          >
            {pending ? "Saving..." : "Save"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function TripFeeDialog({
  fee,
  suggested,
  currency,
  onClose,
}: {
  fee: TripFee;
  suggested: number;
  currency: string;
  onClose: () => void;
}) {
  const { pending, perform } = usePayrollAction();
  const [amount, setAmount] = useState<number | "">(fee.amount ?? (suggested || ""));

  return (
    <Dialog open onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="max-w-lg! gap-4">
        <DialogHeader className="gap-2">
          <DialogTitle>Trip fee</DialogTitle>
          <DialogDescription>
            {fee.staffName} · {fee.groupName}
          </DialogDescription>
        </DialogHeader>
        <AmountField label="Fee for this trip" currency={currency} value={amount} onChange={setAmount} />
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            disabled={pending || !amount}
            onClick={() =>
              perform(
                () =>
                  saveTripFeeAction({
                    departureGroupId: fee.departureGroupId,
                    staffId: fee.staffId,
                    amount: Number(amount),
                  }),
                "Trip fee saved",
                onClose,
              )
            }
          >
            {pending ? "Saving..." : "Save"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
