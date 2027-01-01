"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { z } from "zod";

import { capabilitiesForPayroll, type PayrollCapabilities } from "@/lib/access/payroll-access";
import { getCurrentStaffRole } from "@/lib/data/departure-groups/departure-groups";
import { loadPayrollCurrency } from "@/lib/data/payroll/payroll-repository";
import { createClient } from "@/lib/supabase/server";

export type PayrollResult = { ok: true; id?: string } | { ok: false; error: string };

type Db = ReturnType<typeof createClient>;

const id = z.uuid();
const money = z.number().finite().min(0).max(999_999_999);
const amount = money.positive("Enter an amount above zero.");

/** Checks the capability, runs the write and refreshes every screen that shows pay. */
async function run(
  capability: keyof PayrollCapabilities,
  write: (db: Db) => PromiseLike<{ data?: unknown; error: { code?: string; message: string } | null }>,
): Promise<PayrollResult> {
  const { role, agencyId } = await getCurrentStaffRole();
  if (!agencyId || !capabilitiesForPayroll(role)[capability]) {
    return { ok: false, error: "Your role cannot do this." };
  }
  const { data, error } = await write(createClient(await cookies()));
  if (error) {
    // P0001 is a rule raised by the payroll functions, written to be read by people.
    if (error.code === "P0001") return { ok: false, error: error.message };
    console.error("[payroll] write failed:", error.message);
    return { ok: false, error: "Could not save. Check the values and try again." };
  }
  for (const path of ["/payroll", "/finance", "/dashboard"]) revalidatePath(path, path === "/payroll" ? "layout" : "page");
  return { ok: true, id: typeof data === "string" ? data : undefined };
}

const invalid = (error: z.ZodError): PayrollResult => ({ ok: false, error: error.issues[0]?.message ?? "Invalid input." });

export async function saveStaffPayAction(input: { staffId: string; monthlySalary: number; defaultTripFee: number }) {
  const parsed = z.object({ staffId: id, monthlySalary: money, defaultTripFee: money }).safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const { name } = await getCurrentStaffRole();
  return run("managePay", (db) =>
    db.from("staff_pay_profiles").upsert(
      {
        staff_id: parsed.data.staffId,
        monthly_salary: parsed.data.monthlySalary,
        default_trip_fee: parsed.data.defaultTripFee,
        updated_by_name: name ?? "Staff",
        updated_at: new Date().toISOString(),
      },
      { onConflict: "agency_id,staff_id" },
    ),
  );
}

export async function saveTripFeeAction(input: { departureGroupId: string; staffId: string; amount: number }) {
  const parsed = z.object({ departureGroupId: id, staffId: id, amount }).safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const { name } = await getCurrentStaffRole();
  return run("managePay", async (db) =>
    db.from("guide_trip_fees").upsert(
      {
        departure_group_id: parsed.data.departureGroupId,
        staff_id: parsed.data.staffId,
        amount: parsed.data.amount,
        currency: await loadPayrollCurrency(db),
        created_by_name: name ?? "Staff",
      },
      { onConflict: "departure_group_id,staff_id" },
    ),
  );
}

export async function createPayRunAction(month: string): Promise<PayrollResult> {
  const parsed = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Choose a month.").safeParse(month);
  if (!parsed.success) return invalid(parsed.error);
  return run("managePay", async (db) => {
    const result = await db.rpc("create_pay_run", { p_month: `${parsed.data}-01` });
    return result.error?.code === "23505"
      ? { error: { code: "P0001", message: "That month already has a pay run." } }
      : result;
  });
}

export async function addPayLineAction(input: {
  payRunId: string;
  staffId: string;
  kind: "SALARY" | "ALLOWANCE" | "DEDUCTION" | "ADVANCE";
  amount: number;
  note: string;
}) {
  const parsed = z
    .object({
      payRunId: id,
      staffId: id,
      kind: z.enum(["SALARY", "ALLOWANCE", "DEDUCTION", "ADVANCE"]),
      amount,
      note: z.string().trim().max(200),
    })
    .safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  return run("managePay", async (db) => {
    const staff = await db.from("staff_profiles").select("full_name").eq("id", parsed.data.staffId).single();
    if (staff.error) return staff;
    return db.from("pay_run_lines").insert({
      pay_run_id: parsed.data.payRunId,
      staff_id: parsed.data.staffId,
      staff_name: staff.data.full_name,
      kind: parsed.data.kind,
      amount: parsed.data.amount,
      note: parsed.data.note || null,
    });
  });
}

export async function removePayLineAction(lineId: string): Promise<PayrollResult> {
  if (!id.safeParse(lineId).success) return { ok: false, error: "Unknown line." };
  return run("managePay", (db) => db.from("pay_run_lines").delete().eq("id", lineId));
}

export async function deletePayRunAction(runId: string): Promise<PayrollResult> {
  if (!id.safeParse(runId).success) return { ok: false, error: "Unknown pay run." };
  return run("managePay", (db) => db.from("pay_runs").delete().eq("id", runId));
}

export async function submitPayRunAction(runId: string): Promise<PayrollResult> {
  if (!id.safeParse(runId).success) return { ok: false, error: "Unknown pay run." };
  return run("managePay", (db) => db.rpc("submit_pay_run", { p_run: runId }));
}

export async function returnPayRunAction(runId: string, note: string): Promise<PayrollResult> {
  if (!id.safeParse(runId).success) return { ok: false, error: "Unknown pay run." };
  return run("paySalaries", (db) => db.rpc("return_pay_run", { p_run: runId, p_note: note.slice(0, 300) }));
}

export async function payPayRunAction(input: { payRunId: string; paidOn: string; method: string; reference: string }) {
  const parsed = z
    .object({
      payRunId: id,
      paidOn: z.iso.date("Choose the payment date."),
      method: z.enum(["CASH", "BANK_TRANSFER", "CHEQUE", "OTHER"]),
      reference: z.string().trim().max(120),
    })
    .safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  return run("paySalaries", (db) =>
    db.rpc("pay_pay_run", {
      p_run: parsed.data.payRunId,
      p_paid_on: parsed.data.paidOn,
      p_method: parsed.data.method,
      p_reference: parsed.data.reference,
    }),
  );
}
