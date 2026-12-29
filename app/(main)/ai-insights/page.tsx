import { notFound } from "next/navigation";
import { cookies } from "next/headers";

import { capabilitiesForReports } from "@/lib/access/reports-access";
import { getCurrentStaffRole } from "@/lib/data/departure-groups/departure-groups";
import { listInsightsWithEvidence } from "@/lib/data/ai/insights-repository";
import { reportHandledError } from "@/lib/observability/report-error";
import { createClient } from "@/lib/supabase/server";

import AiInsightsView from "./components/ai-insights-view";

/**
 * AI Insights (D2) — deterministic rule generators over existing data, not
 * a model call. See supabase/migrations/20261022090000_ai_insights.sql and
 * lib/insights/generators/*.ts for what "AI" means here: pure, explainable
 * functions, run on demand ("Refresh insights") rather than a hidden
 * background job, since there's no cron/worker infra in this app yet.
 */
export default async function AiInsightsPage() {
  const { role } = await getCurrentStaffRole();
  const can = capabilitiesForReports(role);
  if (!can.viewOverview) notFound();

  const supabase = createClient(await cookies());
  // `null` when the read failed, so the page never states "no insights" for a list it could not load.
  const insights = await listInsightsWithEvidence(supabase).catch((error) => {
    console.error("[ai-insights] the insights could not be read:", error);
    reportHandledError("ai-insights.list", error);
    return null;
  });

  const canManage = role === "ADMIN" || role === "CEO" || role === "OPERATIONS" || role === "MARKETING";

  return <AiInsightsView insights={insights ?? []} canManage={canManage} loadFailed={insights === null} />;
}
