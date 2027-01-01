/** Payroll reads and writes. Row level security decides what each role sees. */

import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import type { PayRun, PayRunStatus, StaffPay, TripFee } from "./payroll";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Db = SupabaseClient<any, any, any>;

function rows(result: { data: unknown; error: { message: string } | null }, what: string): any[] {
  if (result.error) throw new Error(`Payroll: could not read ${what}: ${result.error.message}`);
  return (result.data ?? []) as any[];
}

export async function loadPayrollCurrency(db: Db): Promise<string> {
  const { data, error } = await db.from("agency_settings").select("default_currency").maybeSingle();
  if (error) throw new Error(`Payroll: could not read the agency currency: ${error.message}`);
  return (data?.default_currency as string | undefined) || "LKR";
}

export async function loadPayRuns(db: Db, runId?: string): Promise<PayRun[]> {
  let query = db.from("pay_runs").select("*, pay_run_lines(*)").order("period_month", { ascending: false });
  if (runId) query = query.eq("id", runId);
  return rows(await query, "pay runs").map((r) => ({
    id: r.id,
    periodMonth: r.period_month,
    currency: r.currency,
    status: r.status as PayRunStatus,
    createdByName: r.created_by_name,
    returnNote: r.return_note,
    paidOn: r.paid_on,
    paidByName: r.paid_by_name,
    paymentMethod: r.payment_method,
    paymentReference: r.payment_reference,
    lines: (r.pay_run_lines as any[])
      .map((l) => ({
        id: l.id,
        payRunId: l.pay_run_id,
        staffId: l.staff_id,
        staffName: l.staff_name,
        kind: l.kind,
        amount: Number(l.amount),
        note: l.note,
      }))
      .sort((a, b) => a.staffName.localeCompare(b.staffName) || a.kind.localeCompare(b.kind)),
  }));
}

/** Active staff with their pay profile; zeroes where HR has not set one. */
export async function loadStaffPay(db: Db): Promise<StaffPay[]> {
  const [staff, profiles] = await Promise.all([
    db.from("staff_profiles").select("id, full_name, role").eq("status", "ACTIVE").order("full_name"),
    db.from("staff_pay_profiles").select("staff_id, monthly_salary, default_trip_fee"),
  ]);
  const byStaff = new Map(rows(profiles, "salaries").map((p) => [p.staff_id, p]));
  return rows(staff, "staff").map((s) => ({
    staffId: s.id,
    name: s.full_name,
    role: s.role,
    monthlySalary: Number(byStaff.get(s.id)?.monthly_salary ?? 0),
    defaultTripFee: Number(byStaff.get(s.id)?.default_trip_fee ?? 0),
  }));
}

/**
 * Every guide assignment on a departure group that is not cancelled, joined to
 * the fee set for it. `staffId` narrows it to one guide.
 */
export async function loadTripFees(db: Db, currency: string, staffId?: string): Promise<TripFee[]> {
  let assignmentQuery = db
    .from("staff_group_assignments")
    .select("departure_group_id, staff_profile_id")
    .in("responsibility", ["PRIMARY_GUIDE", "BACKUP_GUIDE"])
    .is("unassigned_at", null);
  let primaryQuery = db.from("departure_groups").select("id, primary_guide_id").not("primary_guide_id", "is", null);
  let feeQuery = db.from("guide_trip_fees").select("*, pay_run_lines(pay_runs(status))");
  if (staffId) {
    assignmentQuery = assignmentQuery.eq("staff_profile_id", staffId);
    primaryQuery = primaryQuery.eq("primary_guide_id", staffId);
    feeQuery = feeQuery.eq("staff_id", staffId);
  }
  const [assignments, primaries, fees] = await Promise.all([assignmentQuery, primaryQuery, feeQuery]);

  const pairs = new Map<string, { groupId: string; staffId: string; fee?: any }>();
  const add = (groupId: string, guide: string, fee?: any) =>
    pairs.set(`${groupId}:${guide}`, { ...pairs.get(`${groupId}:${guide}`), groupId, staffId: guide, ...(fee && { fee }) });
  rows(assignments, "guide assignments").forEach((a) => add(a.departure_group_id, a.staff_profile_id));
  rows(primaries, "primary guides").forEach((g) => add(g.id, g.primary_guide_id));
  // A fee stays listed even if the guide has since been unassigned.
  rows(fees, "trip fees").forEach((f) => add(f.departure_group_id, f.staff_id, f));
  if (pairs.size === 0) return [];

  const list = [...pairs.values()];
  const [groups, names] = await Promise.all([
    db
      .from("departure_groups")
      .select("id, group_name, return_date, group_status")
      .in("id", [...new Set(list.map((p) => p.groupId))]),
    db.from("staff_profiles").select("id, full_name").in("id", [...new Set(list.map((p) => p.staffId))]),
  ]);
  const groupById = new Map(rows(groups, "departure groups").map((g) => [g.id, g]));
  const nameById = new Map(rows(names, "guide names").map((s) => [s.id, s.full_name]));

  return list
    .flatMap(({ groupId, staffId: guide, fee }) => {
      const group = groupById.get(groupId);
      if (!group || (!fee && group.group_status === "CANCELLED")) return [];
      const line = fee?.pay_run_lines;
      const run = Array.isArray(line) ? line[0]?.pay_runs : line?.pay_runs;
      return [
        {
          departureGroupId: groupId,
          groupName: group.group_name as string,
          returnDate: group.return_date as string,
          staffId: guide,
          staffName: (nameById.get(guide) as string | undefined) ?? "Staff member",
          feeId: (fee?.id as string | undefined) ?? null,
          amount: fee ? Number(fee.amount) : null,
          currency: (fee?.currency as string | undefined) ?? currency,
          runStatus: (run?.status as PayRunStatus | undefined) ?? null,
        },
      ];
    })
    .sort((a, b) => b.returnDate.localeCompare(a.returnDate));
}

export interface DashboardPayroll {
  currency: string;
  runs: PayRun[];
  /** The people this viewer may see; a guide gets only themselves. */
  staff: StaffPay[];
  fees: TripFee[];
}

/** Everything the HR blocks and the guide's Earnings block are built from. */
export async function loadDashboardPayroll(db: Db, ownStaffId: string | null): Promise<DashboardPayroll> {
  const currency = await loadPayrollCurrency(db);
  const [runs, staff, fees] = await Promise.all([
    loadPayRuns(db),
    loadStaffPay(db),
    loadTripFees(db, currency, ownStaffId ?? undefined),
  ]);
  return { currency, runs, staff, fees };
}
