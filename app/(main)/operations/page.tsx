import { notFound } from "next/navigation";
import { cookies } from "next/headers";

import { canOpenOperationsTab, capabilitiesForOperations } from "@/lib/access/operations-access";
import { colomboDayKey } from "@/lib/date";
import { createAdminClient, hasAdminClient } from "@/lib/supabase/admin";
import { loadCopilotSummary, loadInTripGroups } from "@/lib/data/operations/operations-insights-repository";
import { capabilitiesForPilgrims } from "@/lib/access/pilgrims-access";
import { capabilitiesForDocuments } from "@/lib/access/documents-access";
import { capabilitiesForVisa } from "@/lib/access/visa-access";
import { listAllSupportRequests } from "@/lib/data/operations/support-repository";
import { listAllRooms } from "@/lib/data/operations/hotels-repository";
import { redactOperationsSnapshot } from "@/lib/data/operations/operations-redaction";
import { getCurrentDepartureCapabilities } from "@/lib/data/departure-groups/departure-groups";
import { buildOperationsSnapshot, getCurrentStaffRole, loadRecentlyCompletedTaskIds } from "@/lib/data/operations/operations-repository";
import { loadActiveStaffByRole, loadAssignedGroupIds } from "@/lib/data/team/team-repository";
import { createClient } from "@/lib/supabase/server";
import { listUnacknowledgedConversationHandoffs } from "@/lib/data/inbox/conversation-handoff-repository";

import OperationsControlCenter from "./components/operations-control-center";
import { canViewSupportCases, restrictSupportCasesToGroups } from "./support-cases";
import {
  resolveOperationsWorkspaceTab,
  resolveOperationsWorkspaceView,
  type OperationsWorkspaceSearchParams,
} from "./operations-workspace-navigation";
import { OperationsProvider } from "./operations-store";

/**
 * Operations Control Center. A Server Component so every "days to
 * departure" / blocker / readiness derivation is measured against a clock
 * decided once and serialised down — same reasoning as
 * `app/(main)/visa/page.tsx` and `app/(main)/documents/page.tsx`.
 *
 * Unlike Visa and Documents, there is no dedicated database view: the unit
 * of work is `loadStore()` across every group that has not departed, and the
 * snapshot is assembled by reusing `buildBlockers` / `buildSupplierLines` /
 * `scoreReadiness` from `lib/data/departure-groups/departure-groups.ts` so this page can never
 * disagree with the Departure Group detail page about what counts as a
 * blocker. See `lib/data/operations/operations-repository.ts`.
 */
export const dynamic = "force-dynamic";

export default async function OperationsPage({
  searchParams,
}: {
  searchParams: Promise<OperationsWorkspaceSearchParams>;
}) {
  const query = await searchParams;
  const { role, name, staffId, agencyId } = await getCurrentStaffRole();
  const can = capabilitiesForOperations(role);
  if (!can.viewModule) notFound();

  const supabase = createClient(await cookies());
  const assignedGroupIds =
    role === "GUIDE" && staffId ? await loadAssignedGroupIds(supabase, staffId) : [];
  const tab = resolveOperationsWorkspaceTab(query);
  const isRoomingBoardOpen =
    tab === "accommodation" && resolveOperationsWorkspaceView(tab, query) === "rooming-board";
  const pilgrimCan = capabilitiesForPilgrims(role);
  const canSeeSupportCases = canViewSupportCases(pilgrimCan);
  const departureCan = await getCurrentDepartureCapabilities();
  // A list that failed to load is reported, so it never reads as an empty queue.
  const loadFailures: string[] = [];
  const failed = <T,>(source: string, fallback: T) => (cause: unknown) => {
    console.error(`Could not load ${source} for Operations:`, cause);
    loadFailures.push(source);
    return fallback;
  };
  const [fullSnapshot, guideOptions, handoffs, allSupportCases, allRooms, recentlyCompletedTaskIds] = await Promise.all([
    buildOperationsSnapshot(supabase, role, assignedGroupIds, departureCan),
    can.assignGuide ? loadActiveStaffByRole(supabase, "GUIDE") : Promise.resolve([]),
    agencyId && can.acknowledgeInboxHandoff ? listUnacknowledgedConversationHandoffs(supabase, agencyId).catch(failed("Sales handoffs", [])) : Promise.resolve([]),
    // Fetched only for roles that pass the pilgrim Support tab's own gate, so
    // case detail (which can be medical) never reaches a role without access.
    canSeeSupportCases
      ? listAllSupportRequests(supabase).catch(failed("Support cases", null))
      : Promise.resolve(null),
    isRoomingBoardOpen
      ? listAllRooms(supabase).catch(failed("Rooming board", []))
      : Promise.resolve(null),
    loadRecentlyCompletedTaskIds(supabase, new Date().toISOString()).catch(failed("Completed tasks", [])),
  ]);
  const snapshot = redactOperationsSnapshot(fullSnapshot, can);
  const [copilot, inTrip] = await Promise.all([
    agencyId && hasAdminClient()
      ? loadCopilotSummary(supabase, createAdminClient(), agencyId, snapshot.groups).catch(failed("Copilot status", null))
      : Promise.resolve(null),
    canOpenOperationsTab(can, "in-trip")
      ? loadInTripGroups(supabase, colomboDayKey(snapshot.nowIso), can.assignedGroupOnly ? assignedGroupIds : null).catch(
          failed("Trips under way", null),
        )
      : Promise.resolve([]),
  ]);
  snapshot.loadWarnings = [...snapshot.loadWarnings, ...loadFailures];
  // Guides only ever see support cases and rooms of the groups they are assigned to.
  const supportCases =
    allSupportCases && (pilgrimCan.assignedGroupOnly || can.assignedGroupOnly)
      ? restrictSupportCasesToGroups(allSupportCases, assignedGroupIds)
      : allSupportCases;
  // Rooms carry traveller names: only for the groups in this snapshot, and only for roles that may see them.
  const openGroupIds = new Set(snapshot.groups.map((g) => g.id));
  const roomingBoardRooms =
    allRooms && can.viewPilgrimContactDetails
      ? allRooms.filter((room) => openGroupIds.has(room.departureGroupId))
      : allRooms && [];

  return (
    <OperationsProvider
      snapshot={snapshot}
      currentStaffName={name}
      role={role}
      can={can}
      guideOptions={guideOptions}
      handoffs={handoffs}
      supportCases={supportCases}
      canManageSupportCases={pilgrimCan.manageSupportRequests}
      canOpenDocuments={capabilitiesForDocuments(role).viewModule}
      canOpenVisa={capabilitiesForVisa(role).viewModule}
      roomingBoardRooms={roomingBoardRooms}
      recentlyCompletedTaskIds={recentlyCompletedTaskIds}
      copilot={copilot}
      inTrip={inTrip}
    >
      <OperationsControlCenter />
    </OperationsProvider>
  );
}
