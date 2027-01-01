import { describe, expect, it } from "vitest";

import { guideEarnings, netTotal, payTotals, type PayLine, type PayRun, type TripFee } from "./payroll";

const line = (kind: PayLine["kind"], amount: number, staffId = "g1"): PayLine => ({
  id: `${kind}-${amount}`,
  payRunId: "r",
  staffId,
  staffName: "Guide",
  kind,
  amount,
  note: null,
});

const run = (over: Partial<PayRun>): PayRun => ({
  id: "r",
  periodMonth: "2027-01-01",
  currency: "LKR",
  status: "PAID",
  createdByName: "HR",
  returnNote: null,
  paidOn: "2027-01-31",
  paidByName: "Finance",
  paymentMethod: "CASH",
  paymentReference: null,
  lines: [],
  ...over,
});

const fee = (over: Partial<TripFee>): TripFee => ({
  departureGroupId: "d",
  groupName: "Group",
  returnDate: "2027-01-10",
  staffId: "g1",
  staffName: "Guide",
  feeId: "f",
  amount: 500,
  currency: "LKR",
  runStatus: null,
  ...over,
});

describe("payroll totals", () => {
  it("subtracts deductions and advances", () => {
    expect(netTotal([line("SALARY", 1000.1), line("ALLOWANCE", 0.2), line("DEDUCTION", 100), line("ADVANCE", 50)])).toBe(
      850.3,
    );
  });

  it("separates what is waiting from what was paid, in one currency", () => {
    const totals = payTotals(
      [
        run({ status: "SUBMITTED", paidOn: null, lines: [line("SALARY", 300)] }),
        run({ lines: [line("SALARY", 200)] }),
        run({ currency: "USD", lines: [line("SALARY", 999)] }),
        run({ paidOn: "2026-12-31", lines: [line("SALARY", 999)] }),
      ],
      "LKR",
      "2027-02-01T00:00:00Z",
    );
    expect(totals).toEqual({ awaitingPayment: 300, runsAwaiting: 1, paidThisYear: 200 });
  });

  it("shows a guide only their own pay and unpaid fees", () => {
    const earnings = guideEarnings({
      staffId: "g1",
      runs: [run({ lines: [line("TRIP_FEE", 500), line("SALARY", 900, "other")] })],
      fees: [fee({ runStatus: "PAID" }), fee({ amount: 700 }), fee({ staffId: "other" })],
      monthlySalary: 0,
      currency: "LKR",
      nowIso: "2027-02-01T00:00:00Z",
    });
    expect(earnings.paidThisYear).toBe(500);
    expect(earnings.feesDue).toBe(700);
    expect(earnings.fees).toHaveLength(2);
  });
});
