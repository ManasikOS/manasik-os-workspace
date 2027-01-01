import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";

import { capabilitiesForPayroll } from "@/lib/access/payroll-access";
import { getCurrentStaffRole } from "@/lib/data/departure-groups/departure-groups";
import { loadPayRuns, loadPayrollCurrency, loadStaffPay, loadTripFees } from "@/lib/data/payroll/payroll-repository";
import { createClient } from "@/lib/supabase/server";

import PayrollView from "./components/payroll-view";

export const metadata: Metadata = { title: "Payroll" };
export const dynamic = "force-dynamic";

export default async function PayrollPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { role } = await getCurrentStaffRole();
  const can = capabilitiesForPayroll(role);
  if (!can.viewModule) notFound();

  const supabase = createClient(await cookies());
  const currency = await loadPayrollCurrency(supabase);
  const [runs, staff, fees, { tab }] = await Promise.all([
    loadPayRuns(supabase),
    // Finance reads pay, not the staff directory, so these two tabs are HR's.
    role === "FINANCE" ? Promise.resolve([]) : loadStaffPay(supabase),
    role === "FINANCE" ? Promise.resolve([]) : loadTripFees(supabase, currency),
    searchParams,
  ]);

  return (
    <PayrollView
      runs={runs}
      staff={staff}
      fees={fees}
      currency={currency}
      can={can}
      showStaffTabs={role !== "FINANCE"}
      initialTab={tab}
    />
  );
}
