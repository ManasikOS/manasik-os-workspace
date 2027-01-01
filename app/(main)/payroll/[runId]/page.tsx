import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";

import { capabilitiesForPayroll } from "@/lib/access/payroll-access";
import { getCurrentStaffRole } from "@/lib/data/departure-groups/departure-groups";
import { loadPayRuns, loadStaffPay } from "@/lib/data/payroll/payroll-repository";
import { createClient } from "@/lib/supabase/server";

import PayRunView from "../components/pay-run-view";

export const metadata: Metadata = { title: "Pay run" };
export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function PayRunPage({ params }: { params: Promise<{ runId: string }> }) {
  const [{ role }, { runId }] = await Promise.all([getCurrentStaffRole(), params]);
  const can = capabilitiesForPayroll(role);
  if (!can.viewModule || !UUID.test(runId)) notFound();

  const supabase = createClient(await cookies());
  const [[run], staff] = await Promise.all([
    loadPayRuns(supabase, runId),
    can.managePay ? loadStaffPay(supabase) : Promise.resolve([]),
  ]);
  if (!run) notFound();

  return <PayRunView run={run} staff={staff} can={can} />;
}
