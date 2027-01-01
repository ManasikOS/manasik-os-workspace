/** Payroll types and arithmetic. No I/O. */

export type PayRunStatus = "DRAFT" | "SUBMITTED" | "PAID";
export type PayLineKind = "SALARY" | "TRIP_FEE" | "ALLOWANCE" | "DEDUCTION" | "ADVANCE";

export const PAY_LINE_LABELS: Record<PayLineKind, string> = {
  SALARY: "Salary",
  TRIP_FEE: "Trip fee",
  ALLOWANCE: "Allowance",
  DEDUCTION: "Deduction",
  ADVANCE: "Advance",
};

export const PAY_RUN_STATUS_LABELS: Record<PayRunStatus, string> = {
  DRAFT: "Draft",
  SUBMITTED: "With Finance",
  PAID: "Paid",
};

export const PAY_RUN_STATUS_TONE = { DRAFT: "neutral", SUBMITTED: "warning", PAID: "success" } as const;

export interface PayLine {
  id: string;
  payRunId: string;
  staffId: string;
  staffName: string;
  kind: PayLineKind;
  amount: number;
  note: string | null;
}

export interface PayRun {
  id: string;
  /** First day of the month, `YYYY-MM-DD`. */
  periodMonth: string;
  currency: string;
  status: PayRunStatus;
  createdByName: string;
  returnNote: string | null;
  paidOn: string | null;
  paidByName: string | null;
  paymentMethod: string | null;
  paymentReference: string | null;
  lines: PayLine[];
}

export interface StaffPay {
  staffId: string;
  name: string;
  role: string;
  monthlySalary: number;
  defaultTripFee: number;
}

/** One guide on one departure group, with the fee if HR has set it. */
export interface TripFee {
  departureGroupId: string;
  groupName: string;
  returnDate: string;
  staffId: string;
  staffName: string;
  feeId: string | null;
  amount: number | null;
  currency: string;
  /** Status of the pay run carrying this fee; null while it is on none. */
  runStatus: PayRunStatus | null;
}

const SUBTRACTED: ReadonlySet<PayLineKind> = new Set(["DEDUCTION", "ADVANCE"]);

export function signedAmount(line: Pick<PayLine, "kind" | "amount">): number {
  return SUBTRACTED.has(line.kind) ? -line.amount : line.amount;
}

export function netTotal(lines: readonly Pick<PayLine, "kind" | "amount">[]): number {
  // Summed in cents so long runs do not drift.
  return lines.reduce((sum, line) => sum + Math.round(signedAmount(line) * 100), 0) / 100;
}

export function monthLabel(periodMonth: string): string {
  return new Date(`${periodMonth}T00:00:00Z`).toLocaleDateString("en-GB", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

export interface PayTotals {
  /** Net of runs waiting for Finance. */
  awaitingPayment: number;
  paidThisYear: number;
  runsAwaiting: number;
}

/** Totals in `currency` only; a run in another currency is not added up with it. */
export function payTotals(runs: readonly PayRun[], currency: string, nowIso: string): PayTotals {
  const inCurrency = runs.filter((r) => r.currency === currency);
  const year = nowIso.slice(0, 4);
  const submitted = inCurrency.filter((r) => r.status === "SUBMITTED");
  return {
    awaitingPayment: netTotal(submitted.flatMap((r) => r.lines)),
    runsAwaiting: submitted.length,
    paidThisYear: netTotal(
      inCurrency.filter((r) => r.status === "PAID" && r.paidOn?.startsWith(year)).flatMap((r) => r.lines),
    ),
  };
}

/** Net pay per month, oldest first, for the months that have a run. */
export function monthlyPayCost(runs: readonly PayRun[], currency: string): { month: string; total: number }[] {
  return runs
    .filter((r) => r.currency === currency)
    .sort((a, b) => a.periodMonth.localeCompare(b.periodMonth))
    .slice(-12)
    .map((r) => ({ month: r.periodMonth, total: netTotal(r.lines) }));
}

export interface GuideEarnings {
  paidThisYear: number;
  /** Fees set for this guide that have not been paid yet. */
  feesDue: number;
  monthlySalary: number;
  fees: TripFee[];
  payslips: { runId: string; periodMonth: string; paidOn: string; total: number; currency: string }[];
}

export function guideEarnings(input: {
  staffId: string;
  runs: readonly PayRun[];
  fees: readonly TripFee[];
  monthlySalary: number;
  currency: string;
  nowIso: string;
}): GuideEarnings {
  const year = input.nowIso.slice(0, 4);
  const payslips = input.runs
    .filter((r) => r.status === "PAID" && r.paidOn && r.lines.some((l) => l.staffId === input.staffId))
    .map((r) => ({
      runId: r.id,
      periodMonth: r.periodMonth,
      paidOn: r.paidOn as string,
      currency: r.currency,
      total: netTotal(r.lines.filter((l) => l.staffId === input.staffId)),
    }))
    .sort((a, b) => b.periodMonth.localeCompare(a.periodMonth));
  const fees = input.fees
    .filter((f) => f.staffId === input.staffId && f.amount !== null)
    .sort((a, b) => b.returnDate.localeCompare(a.returnDate));
  return {
    monthlySalary: input.monthlySalary,
    fees,
    payslips,
    paidThisYear:
      payslips
        .filter((p) => p.currency === input.currency && p.paidOn.startsWith(year))
        .reduce((sum, p) => sum + Math.round(p.total * 100), 0) / 100,
    feesDue:
      fees
        .filter((f) => f.currency === input.currency && f.runStatus !== "PAID")
        .reduce((sum, f) => sum + Math.round((f.amount ?? 0) * 100), 0) / 100,
  };
}
