"use client";

import { ChevronDown, Plus, Trash2 } from "lucide-react";
import { useState } from "react";

import { formatDate, formatExactCurrency } from "@/app/(main)/departure-groups/utils";
import { KpiCard, KpiRow } from "@/components/data-table/kpi-card";
import { DateTimePicker } from "@/components/shared/date-time-picker";
import PageHeader from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { InputGroup, InputGroupAddon, InputGroupInput, InputGroupText } from "@/components/ui/input-group";
import { TableCell, TableRow } from "@/components/ui/table";
import { EmptyState } from "@/components/ui/tone-badge";
import type { PayrollCapabilities } from "@/lib/access/payroll-access";
import { colomboDayKey } from "@/lib/date";
import { PAYMENT_METHOD_LABELS } from "@/lib/data/finance/finance-copy";
import {
  PAY_LINE_LABELS,
  PAY_RUN_STATUS_LABELS,
  monthLabel,
  netTotal,
  signedAmount,
  type PayRun,
  type StaffPay,
} from "@/lib/data/payroll/payroll";

import {
  addPayLineAction,
  deletePayRunAction,
  payPayRunAction,
  removePayLineAction,
  returnPayRunAction,
  submitPayRunAction,
} from "../actions";
import { AmountField } from "./amount-field";
import { PayrollTable } from "./payroll-table";
import { usePayrollAction } from "./use-payroll-action";

const METHODS = ["BANK_TRANSFER", "CASH", "CHEQUE", "OTHER"] as const;
const MANUAL_KINDS = ["ALLOWANCE", "DEDUCTION", "ADVANCE", "SALARY"] as const;

export default function PayRunView({
  run,
  staff,
  can,
}: {
  run: PayRun;
  staff: StaffPay[];
  can: PayrollCapabilities;
}) {
  const { pending, perform } = usePayrollAction();
  const [dialog, setDialog] = useState<"line" | "pay" | "return" | null>(null);
  const editable = can.managePay && run.status === "DRAFT";
  const total = netTotal(run.lines);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        breadcrumb={[
          { title: "Home", link: "/dashboard" },
          { title: "Payroll", link: "/payroll" },
          { title: monthLabel(run.periodMonth), link: `/payroll/${run.id}` },
        ]}
        title={`${monthLabel(run.periodMonth)} pay run`}
        subTitle={`Prepared by ${run.createdByName}`}
        action={
          <div className="flex flex-wrap justify-end gap-2">
            {editable && (
              <>
                <Button
                  variant="ghost"
                  disabled={pending}
                  onClick={() => perform(() => deletePayRunAction(run.id), "Draft deleted")}
                >
                  Delete draft
                </Button>
                <Button variant="outline" onClick={() => setDialog("line")}>
                  <Plus /> Add line
                </Button>
                <Button
                  disabled={pending || run.lines.length === 0}
                  onClick={() => perform(() => submitPayRunAction(run.id), "Sent to Finance")}
                >
                  Send to Finance
                </Button>
              </>
            )}
            {can.paySalaries && run.status === "SUBMITTED" && (
              <>
                <Button variant="outline" onClick={() => setDialog("return")}>
                  Send back
                </Button>
                <Button onClick={() => setDialog("pay")}>Record payment</Button>
              </>
            )}
          </div>
        }
      />

      {run.returnNote && run.status === "DRAFT" && (
        <p className="text-sm text-muted-foreground">Sent back by Finance: {run.returnNote}</p>
      )}

      <KpiRow columns={3}>
        <KpiCard title="Net pay" value={formatExactCurrency(total, run.currency)} />
        <KpiCard title="People" value={String(new Set(run.lines.map((l) => l.staffId)).size)} />
        <KpiCard
          title="Status"
          value={PAY_RUN_STATUS_LABELS[run.status]}
          desc={
            run.paidOn
              ? `Paid ${formatDate(run.paidOn)} by ${run.paidByName}, ${
                  PAYMENT_METHOD_LABELS[run.paymentMethod as keyof typeof PAYMENT_METHOD_LABELS] ?? run.paymentMethod
                }${run.paymentReference ? `, ${run.paymentReference}` : ""}`
              : undefined
          }
        />
      </KpiRow>

      {run.lines.length === 0 ? (
        <EmptyState title="No lines" description="Add a line, or set salaries before creating the pay run." />
      ) : (
        <PayrollTable columns={["Name", "Item", "Note", "Amount", ""]}>
          {run.lines.map((line) => (
            <TableRow key={line.id} className="hover:bg-muted/50">
              <TableCell className="px-4 py-3 text-sm">{line.staffName}</TableCell>
              <TableCell className="px-4 py-3 text-xs">{PAY_LINE_LABELS[line.kind]}</TableCell>
              <TableCell className="px-4 py-3 text-xs text-muted-foreground">{line.note ?? "-"}</TableCell>
              <TableCell className="px-4 py-3 text-sm tabular-nums">
                {formatExactCurrency(signedAmount(line), run.currency)}
              </TableCell>
              <TableCell className="px-4 py-3 text-right">
                {editable && (
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Remove ${PAY_LINE_LABELS[line.kind]} for ${line.staffName}`}
                    disabled={pending}
                    onClick={() => perform(() => removePayLineAction(line.id), "Line removed")}
                  >
                    <Trash2 />
                  </Button>
                )}
              </TableCell>
            </TableRow>
          ))}
        </PayrollTable>
      )}

      {dialog === "line" && <AddLineDialog run={run} staff={staff} onClose={() => setDialog(null)} />}
      {dialog === "pay" && <PayDialog run={run} total={total} onClose={() => setDialog(null)} />}
      {dialog === "return" && <ReturnDialog run={run} onClose={() => setDialog(null)} />}
    </div>
  );
}

/** A choose-one field: a dropdown menu with a check mark on the chosen option. */
function MenuField<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T | "";
  options: { value: T; label: string }[];
  onChange: (next: T) => void;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button variant="outline" className="w-full justify-between">
            <span className="truncate">
              {label}: {options.find((o) => o.value === value)?.label ?? "Choose"}
            </span>
            <ChevronDown />
          </Button>
        }
      />
      <DropdownMenuContent align="start" className="min-w-52">
        {options.map((o) => (
          <DropdownMenuItem key={o.value} selected={o.value === value} onClick={() => onChange(o.value)}>
            {o.label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function AddLineDialog({ run, staff, onClose }: { run: PayRun; staff: StaffPay[]; onClose: () => void }) {
  const { pending, perform } = usePayrollAction();
  const [staffId, setStaffId] = useState("");
  const [kind, setKind] = useState<(typeof MANUAL_KINDS)[number]>("ALLOWANCE");
  const [amount, setAmount] = useState<number | "">("");
  const [note, setNote] = useState("");

  return (
    <Dialog open onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="max-w-lg! gap-4">
        <DialogHeader className="gap-2">
          <DialogTitle>Add line</DialogTitle>
          <DialogDescription>Deductions and advances are taken off the net pay.</DialogDescription>
        </DialogHeader>
        <MenuField
          label="Person"
          value={staffId}
          options={staff.map((s) => ({ value: s.staffId, label: s.name }))}
          onChange={setStaffId}
        />
        <MenuField
          label="Item"
          value={kind}
          options={MANUAL_KINDS.map((k) => ({ value: k, label: PAY_LINE_LABELS[k] }))}
          onChange={setKind}
        />
        <AmountField label="Amount" currency={run.currency} value={amount} onChange={setAmount} />
        <InputGroup>
          <InputGroupAddon align="block-start">
            <InputGroupText>Note</InputGroupText>
          </InputGroupAddon>
          <InputGroupInput aria-label="Note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Optional" />
        </InputGroup>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            disabled={pending || !staffId || !amount}
            onClick={() =>
              perform(
                () => addPayLineAction({ payRunId: run.id, staffId, kind, amount: Number(amount), note }),
                "Line added",
                onClose,
              )
            }
          >
            Add
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function PayDialog({ run, total, onClose }: { run: PayRun; total: number; onClose: () => void }) {
  const { pending, perform } = usePayrollAction();
  const [paidAt, setPaidAt] = useState(() => `${colomboDayKey(new Date())}T12:00`);
  const [method, setMethod] = useState<(typeof METHODS)[number]>("BANK_TRANSFER");
  const [reference, setReference] = useState("");

  return (
    <Dialog open onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="max-w-lg! gap-4">
        <DialogHeader className="gap-2">
          <DialogTitle>Record payment</DialogTitle>
          <DialogDescription>
            {monthLabel(run.periodMonth)}, {formatExactCurrency(total, run.currency)}. This cannot be undone.
          </DialogDescription>
        </DialogHeader>
        <DateTimePicker label="Payment Date *" value={paidAt} onChange={setPaidAt} />
        <MenuField
          label="Method"
          value={method}
          options={METHODS.map((m) => ({ value: m, label: PAYMENT_METHOD_LABELS[m] }))}
          onChange={setMethod}
        />
        <InputGroup>
          <InputGroupAddon align="block-start">
            <InputGroupText>Reference</InputGroupText>
          </InputGroupAddon>
          <InputGroupInput
            aria-label="Reference"
            value={reference}
            onChange={(e) => setReference(e.target.value)}
            placeholder="Bank transfer ID or voucher number"
          />
        </InputGroup>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            disabled={pending || !paidAt}
            onClick={() =>
              perform(
                () => payPayRunAction({ payRunId: run.id, paidOn: paidAt.slice(0, 10), method, reference }),
                "Payment recorded",
                onClose,
              )
            }
          >
            {pending ? "Saving..." : "Record payment"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ReturnDialog({ run, onClose }: { run: PayRun; onClose: () => void }) {
  const { pending, perform } = usePayrollAction();
  const [note, setNote] = useState("");

  return (
    <Dialog open onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="max-w-lg! gap-4">
        <DialogHeader className="gap-2">
          <DialogTitle>Send back to HR</DialogTitle>
          <DialogDescription>The pay run becomes a draft again.</DialogDescription>
        </DialogHeader>
        <InputGroup>
          <InputGroupAddon align="block-start">
            <InputGroupText>What needs changing</InputGroupText>
          </InputGroupAddon>
          <InputGroupInput aria-label="What needs changing" value={note} onChange={(e) => setNote(e.target.value)} />
        </InputGroup>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={pending} onClick={() => perform(() => returnPayRunAction(run.id, note), "Sent back to HR", onClose)}>
            Send back
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
