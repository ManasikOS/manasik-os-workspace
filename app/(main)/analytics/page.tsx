import { notFound } from "next/navigation";
import { cookies } from "next/headers";

import { capabilitiesForReports } from "@/lib/access/reports-access";
import { getCurrentStaffRole } from "@/lib/data/departure-groups/departure-groups";
import { listCampaignsWithMetrics } from "@/lib/data/marketing/campaigns-repository";
import { listAudiences } from "@/lib/data/marketing/audiences-repository";
import { listReferrersWithMetrics, listReferralsWithReferrer } from "@/lib/data/marketing/referrals-repository";
import { listLoyaltyPilgrimSummaries } from "@/lib/data/marketing/loyalty-repository";
import { listSalesAgentsWithMetrics } from "@/lib/data/portals/agent-portal-repository";
import { listSurveysWithStats } from "@/lib/data/marketing/feedback-repository";
import { reportHandledError } from "@/lib/observability/report-error";
import { createClient } from "@/lib/supabase/server";

import AnalyticsView, { type AnalyticsSource } from "./components/analytics-view";

/**
 * Analytics (D1) — read-only cross-cut over the Growth/Relationships
 * modules built in Phase C (Campaigns, Audiences, Referrals, Loyalty,
 * Agent Portal, Feedback). Deliberately does not duplicate the existing
 * Reports module (lib/access/reports-access.ts), which already covers
 * Sales/Finance/Groups/Pilgrims/Suppliers in depth and predates these
 * modules — this page is the one place that ties the newer ones together,
 * reading every number live off each module's own repository rather than
 * caching or recomputing anything itself.
 */
export default async function AnalyticsPage() {
  const { role } = await getCurrentStaffRole();
  const can = capabilitiesForReports(role);
  if (!can.viewOverview) notFound();

  const supabase = createClient(await cookies());
  // A source that cannot be read is named on the page, so its figures are never mistaken for zero.
  const unavailable: AnalyticsSource[] = [];
  const read = <T,>(source: AnalyticsSource, rows: Promise<T[]>): Promise<T[]> =>
    rows.catch((error) => {
      console.error(`[analytics] ${source} could not be read:`, error);
      reportHandledError(`analytics.${source}`, error);
      unavailable.push(source);
      return [];
    });
  const [campaigns, audiences, referrers, referrals, loyaltyPilgrims, agents, surveys] = await Promise.all([
    read("campaigns", listCampaignsWithMetrics(supabase)),
    read("audiences", listAudiences(supabase)),
    read("referrers", listReferrersWithMetrics(supabase)),
    read("referrals", listReferralsWithReferrer(supabase)),
    read("loyalty", listLoyaltyPilgrimSummaries(supabase)),
    read("agents", listSalesAgentsWithMetrics(supabase)),
    read("surveys", listSurveysWithStats(supabase)),
  ]);

  return (
    <AnalyticsView
      campaigns={campaigns}
      audiences={audiences}
      referrers={referrers}
      referrals={referrals}
      loyaltyPilgrims={loyaltyPilgrims}
      agents={agents}
      surveys={surveys}
      unavailable={unavailable}
    />
  );
}
