import { cookies } from "next/headers";

import { getPortalAgentSession, loadAgencyCurrency } from "@/lib/data/portals/agent-portal-auth";
import {
  listCommissionAccrualsForAgent,
  listPortalAllocations,
  listSubmissionsForAgent,
} from "@/lib/data/portals/agent-portal-repository";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

import AgentPortalDashboardView from "./components/agent-portal-dashboard-view";

export default async function AgentPortalDashboardPage() {
  const supabase = createClient(await cookies());
  const session = await getPortalAgentSession(supabase);
  if (!session) return null; // Guarded by the (authenticated) layout — this should be unreachable.

  const [allocations, submissions, accruals, currency] = await Promise.all([
    listPortalAllocations(supabase, session.id),
    listSubmissionsForAgent(supabase, session.id),
    listCommissionAccrualsForAgent(supabase, session.id),
    loadAgencyCurrency(createAdminClient(), session.agencyId),
  ]);

  return (
    <AgentPortalDashboardView
      name={session.name}
      agencyName={session.agencyName}
      allocations={allocations}
      submissions={submissions}
      accruals={accruals}
      currency={currency}
    />
  );
}
