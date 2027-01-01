/**
 * Payroll capabilities. Fixed per base role (not editable per custom role)
 * because the payroll tables' row level security checks the same base roles.
 */

import type { StaffRole } from "@/lib/access/departure-groups-access";

export interface PayrollCapabilities {
  viewModule: boolean;
  /** Set salaries and trip fees, build and submit pay runs. */
  managePay: boolean;
  /** Record the salary payment, or send a run back to HR. */
  paySalaries: boolean;
  /** A guide's view of their own trip fees and payslips. */
  viewOwnEarnings: boolean;
}

export function capabilitiesForPayroll(role: StaffRole): PayrollCapabilities {
  return {
    viewModule: role === "ADMIN" || role === "CEO" || role === "HR" || role === "FINANCE",
    managePay: role === "ADMIN" || role === "HR",
    paySalaries: role === "ADMIN" || role === "FINANCE",
    viewOwnEarnings: role === "GUIDE",
  };
}
