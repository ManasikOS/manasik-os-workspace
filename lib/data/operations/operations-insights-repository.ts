/**
 * Server-only reads behind the Operations views that sit outside the group snapshot: what
 * Copilot did, trips under way, and the searchable activity trail. Every read takes the group
 * ids or filters the caller is allowed to see, and throws rather than returning an empty list.
 */

import "server-only";

import { listAgencyOpenProposals } from "@/lib/data/departure-groups/departure-groups-agent";
import type { Db } from "@/lib/data/departure-groups/departure-groups-repository";

function rows<T>(result: { data: unknown; error: { message: string } | null }, table: string): T[] {
  if (result.error) throw new Error(`Operations: select on ${table} failed: ${result.error.message}`);
  return (result.data ?? []) as T[];
}

/* ── Copilot ──────────────────────────────────────────────────────────────── */

export interface CopilotGroupReview {
  groupId: string;
  groupName: string;
  /** `null` when Copilot has never run on the group. */
  lastStatus: string | null;
  lastRunAt: string | null;
  pendingApprovals: number;
}

export interface CopilotSummary {
  enabled: boolean;
  groups: CopilotGroupReview[];
}

export const COPILOT_OK_STATUSES = new Set(["OK", "NOOP"]);

export async function loadCopilotSummary(
  client: Db,
  /** Run history is readable by few roles under RLS; only ids the viewer may open are queried. */
  privileged: Db,
  agencyId: string,
  groups: { id: string; groupName: string }[],
): Promise<CopilotSummary> {
  const [settings, proposals, latest] = await Promise.all([
    privileged.from("ai_settings").select("departure_ops_enabled").eq("agency_id", agencyId).maybeSingle(),
    listAgencyOpenProposals(agencyId, client),
    Promise.all(
      groups.map(async (group) => {
        const result = await privileged
          .from("departure_ops_runs")
          .select("status, created_at")
          .eq("agency_id", agencyId)
          .eq("departure_group_id", group.id)
          .order("created_at", { ascending: false })
          .limit(1);
        return rows<{ status: string; created_at: string }>(result, "departure_ops_runs")[0] ?? null;
      }),
    ),
  ]);
  if (settings.error) throw new Error(`Operations: select on ai_settings failed: ${settings.error.message}`);

  return {
    enabled: !!(settings.data as { departure_ops_enabled: boolean } | null)?.departure_ops_enabled,
    groups: groups.map((group, index) => ({
      groupId: group.id,
      groupName: group.groupName,
      lastStatus: latest[index]?.status ?? null,
      lastRunAt: latest[index]?.created_at ?? null,
      pendingApprovals: proposals.filter((p) => p.groupId === group.id && p.status === "PROPOSED").length,
    })),
  };
}

/* ── Trips under way ──────────────────────────────────────────────────────── */

export interface InTripGroup {
  groupId: string;
  groupName: string;
  returnDate: string;
  briefings: { total: number; unacknowledged: { staffId: string; staffName: string; title: string }[] };
  pendingHandovers: { staffId: string; staffName: string; createdAt: string }[];
  latestCheckin: { staffName: string; status: string; note: string | null; createdAt: string } | null;
  itineraryStatus: "PUBLISHED" | "DRAFT" | "MISSING";
}

export async function loadInTripGroups(
  client: Db,
  today: string,
  /** `null` for every group; a list for a role restricted to assigned groups. */
  assignedGroupIds: string[] | null,
): Promise<InTripGroup[]> {
  if (assignedGroupIds && assignedGroupIds.length === 0) return [];
  let query = client
    .from("departure_groups")
    .select("id, group_name, return_date")
    .eq("archived", false)
    .or(
      `group_status.eq.DEPARTED,and(group_status.in.(PREPARING,READY_TO_DEPART),departure_date.lte.${today},return_date.gte.${today})`,
    )
    .order("return_date", { ascending: true });
  if (assignedGroupIds) query = query.in("id", assignedGroupIds);
  const groups = rows<{ id: string; group_name: string; return_date: string }>(await query, "departure_groups");
  if (groups.length === 0) return [];
  const ids = groups.map((g) => g.id);

  const [briefingResult, handoverResult, itineraryResult, checkinResults] = await Promise.all([
    client.from("guide_briefings").select("departure_group_id, staff_id, title, acknowledged_at").in("departure_group_id", ids),
    client
      .from("guide_handovers")
      .select("departure_group_id, to_staff_id, created_at")
      .eq("status", "PENDING")
      .in("departure_group_id", ids),
    client.from("itineraries").select("departure_group_id, status").in("departure_group_id", ids),
    Promise.all(
      ids.map((id) =>
        client
          .from("field_checkins")
          .select("departure_group_id, staff_id, status, note, created_at")
          .eq("departure_group_id", id)
          .order("created_at", { ascending: false })
          .limit(1),
      ),
    ),
  ]);

  type Briefing = { departure_group_id: string; staff_id: string; title: string; acknowledged_at: string | null };
  type Handover = { departure_group_id: string; to_staff_id: string; created_at: string };
  type Checkin = { departure_group_id: string; staff_id: string; status: string; note: string | null; created_at: string };
  const briefings = rows<Briefing>(briefingResult, "guide_briefings");
  const handovers = rows<Handover>(handoverResult, "guide_handovers");
  const itineraries = rows<{ departure_group_id: string; status: "PUBLISHED" | "DRAFT" }>(itineraryResult, "itineraries");
  const checkins = checkinResults.flatMap((result) => rows<Checkin>(result, "field_checkins"));

  const staffIds = [
    ...new Set([...briefings.map((b) => b.staff_id), ...handovers.map((h) => h.to_staff_id), ...checkins.map((c) => c.staff_id)]),
  ];
  const staff = staffIds.length
    ? rows<{ id: string; full_name: string }>(
        await client.from("staff_profiles").select("id, full_name").in("id", staffIds),
        "staff_profiles",
      )
    : [];
  const nameOf = (id: string) => staff.find((s) => s.id === id)?.full_name ?? "Unknown guide";

  return groups.map((group) => {
    const own = briefings.filter((b) => b.departure_group_id === group.id);
    const checkin = checkins.find((c) => c.departure_group_id === group.id);
    return {
      groupId: group.id,
      groupName: group.group_name,
      returnDate: group.return_date,
      briefings: {
        total: own.length,
        unacknowledged: own
          .filter((b) => !b.acknowledged_at)
          .map((b) => ({ staffId: b.staff_id, staffName: nameOf(b.staff_id), title: b.title })),
      },
      pendingHandovers: handovers
        .filter((h) => h.departure_group_id === group.id)
        .map((h) => ({ staffId: h.to_staff_id, staffName: nameOf(h.to_staff_id), createdAt: h.created_at })),
      latestCheckin: checkin
        ? { staffName: nameOf(checkin.staff_id), status: checkin.status, note: checkin.note, createdAt: checkin.created_at }
        : null,
      itineraryStatus: itineraries.find((i) => i.departure_group_id === group.id)?.status ?? "MISSING",
    };
  });
}

/* ── Activity ─────────────────────────────────────────────────────────────── */

export const ACTIVITY_PAGE_SIZE = 50;

/** Entries that carry amounts, withheld from roles without finance visibility. */
export const MONEY_ACTIVITY_TYPES = ["PAYMENT", "BOOKING"];

export interface ActivityFilters {
  groupId: string | null;
  actorName: string | null;
  search: string;
  highImpactOnly: boolean;
  page: number;
}

export interface ActivityEntry {
  id: string;
  groupId: string;
  groupName: string;
  actorName: string;
  entityType: string;
  entityId: string | null;
  message: string;
  createdAt: string;
}

export interface ActivityPage {
  entries: ActivityEntry[];
  total: number;
  groups: { id: string; name: string }[];
  actors: string[];
  /** Copilot proposals that are waiting on a person or failed to run. */
  proposals: { id: string; groupId: string; groupName: string; title: string; status: "AWAITING_APPROVAL" | "FAILED" }[];
}

export async function loadActivityPage(
  client: Db,
  agencyId: string,
  filters: ActivityFilters,
  options: { seesMoney: boolean },
): Promise<ActivityPage> {
  let query = client
    .from("departure_group_activity_logs")
    .select("id, departure_group_id, actor_name_snapshot, entity_type, entity_id, message, created_at", { count: "exact" })
    .order("created_at", { ascending: false })
    .order("id", { ascending: true });
  if (filters.groupId) query = query.eq("departure_group_id", filters.groupId);
  if (filters.actorName) query = query.eq("actor_name_snapshot", filters.actorName);
  if (filters.highImpactOnly) query = query.eq("is_high_impact", true);
  if (filters.search) query = query.ilike("message", `%${filters.search.replace(/[\\%_]/g, "\\$&")}%`);
  if (!options.seesMoney) query = query.not("entity_type", "in", `(${MONEY_ACTIVITY_TYPES.join(",")})`);
  const from = filters.page * ACTIVITY_PAGE_SIZE;

  const [logResult, groupResult, staffResult, proposalResult] = await Promise.all([
    query.range(from, from + ACTIVITY_PAGE_SIZE - 1),
    client.from("departure_groups").select("id, group_name").order("departure_date", { ascending: false }),
    client.from("staff_profiles").select("full_name").eq("agency_id", agencyId).order("full_name"),
    client
      .from("agent_proposals")
      .select("id, departure_group_id, title, status")
      .eq("agency_id", agencyId)
      .in("status", ["PROPOSED", "FAILED"])
      .not("departure_group_id", "is", null)
      .order("created_at", { ascending: false })
      .limit(20),
  ]);

  type Log = {
    id: string;
    departure_group_id: string;
    actor_name_snapshot: string;
    entity_type: string;
    entity_id: string | null;
    message: string;
    created_at: string;
  };
  const groups = rows<{ id: string; group_name: string }>(groupResult, "departure_groups");
  const nameOf = (id: string) => groups.find((g) => g.id === id)?.group_name ?? "—";

  return {
    entries: rows<Log>(logResult, "departure_group_activity_logs").map((log) => ({
      id: log.id,
      groupId: log.departure_group_id,
      groupName: nameOf(log.departure_group_id),
      actorName: log.actor_name_snapshot,
      entityType: log.entity_type,
      entityId: log.entity_id,
      message: log.message,
      createdAt: log.created_at,
    })),
    total: logResult.count ?? 0,
    groups: groups.map((g) => ({ id: g.id, name: g.group_name })),
    actors: rows<{ full_name: string }>(staffResult, "staff_profiles").map((s) => s.full_name),
    proposals: rows<{ id: string; departure_group_id: string; title: string; status: string }>(
      proposalResult,
      "agent_proposals",
    ).map((p) => ({
      id: p.id,
      groupId: p.departure_group_id,
      groupName: nameOf(p.departure_group_id),
      title: p.title,
      status: p.status === "FAILED" ? "FAILED" : "AWAITING_APPROVAL",
    })),
  };
}
