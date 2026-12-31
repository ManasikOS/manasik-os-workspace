import { notFound } from "next/navigation";
import { cookies } from "next/headers";

import { capabilitiesForOperations } from "@/lib/access/operations-access";
import { getCurrentStaffRole } from "@/lib/data/departure-groups/departure-groups";
import { listAgencyOpenProposals } from "@/lib/data/departure-groups/departure-groups-agent";
import { loadAssignedGroupIds } from "@/lib/data/team/team-repository";
import { createClient } from "@/lib/supabase/server";

import ApprovalsQueue from "./approvals-queue";

/**
 * The Departure Operations Agent's approval queue, across every group in
 * the agency — §12.2 of docs/modules/departure-operations-agent-implementation-plan.md.
 * The daily driver: every proposal a human hasn't yet decided on, ranked
 * risk-first. Deliberately its own route rather than woven into the
 * Operations Control Center's existing snapshot/tab system — that system
 * is scoped to one hydration of live groups; proposals are a different,
 * decision-queue shape best read directly.
 */
export const dynamic = "force-dynamic";

export default async function ApprovalsPage() {
  const { role, agencyId, staffId } = await getCurrentStaffRole();
  const can = capabilitiesForOperations(role);
  if (!can.viewModule) notFound();
  if (!agencyId) notFound();

  const supabase = createClient(await cookies());
  const allProposals = await listAgencyOpenProposals(agencyId, supabase);
  // A role restricted to assigned groups only reads those groups' proposals.
  let proposals = allProposals;
  if (can.assignedGroupOnly) {
    const assigned = new Set(staffId ? await loadAssignedGroupIds(supabase, staffId) : []);
    proposals = allProposals.filter((p) => assigned.has(p.groupId));
  }

  return <ApprovalsQueue proposals={proposals} role={role} />;
}
