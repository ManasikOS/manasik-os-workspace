/**
 * Drafts payment reminders that fall due today, for every agency. It only
 * writes DRAFT rows: a person approves each one in Finance > Collections before
 * anything reaches a customer. Safe to run repeatedly — one row per instalment
 * per cadence step.
 */

import { NextResponse, type NextRequest } from "next/server";

import { generatePaymentReminders } from "@/lib/data/finance/finance-repository";
import { hasValidBearerSecret } from "@/lib/security/secure-compare";
import { createAdminClient } from "@/lib/supabase/admin";

const CRON_SECRET = process.env.CRON_SECRET;

export async function GET(request: NextRequest) {
  if (!CRON_SECRET) {
    return NextResponse.json({ error: "CRON_SECRET is not configured" }, { status: 500 });
  }
  if (!hasValidBearerSecret(request.headers.get("authorization"), CRON_SECRET)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { created } = await generatePaymentReminders(createAdminClient(), new Date().toISOString());
  return NextResponse.json({ created }, { status: 200 });
}
