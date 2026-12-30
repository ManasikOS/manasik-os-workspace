/**
 * What Manasik Copilot is actually doing on one group.
 *
 * Run history and agency settings are readable by only a few roles under RLS, so this takes a second,
 * service-role client for the status facts alone. The caller must already have checked that the viewer
 * may open this group.
 */

import "server-only";

import { resolveCopilotMode, type CopilotBlock } from "@/lib/agent/departure-ops/mode";
import type { DepartureOpsAgencyMode, DepartureOpsMode, FindingCategory, FindingSeverity } from "@/lib/agent/kernel/proposals/types";
import type { Db } from "@/lib/data/departure-groups/departure-groups-repository";

export interface GroupAgentFinding {
  id: string;
  severity: FindingSeverity;
  category: FindingCategory;
  headline: string;
  detail: string;
}

export interface GroupCopilotStatus {
  mode: DepartureOpsAgencyMode;
  blockedBy: CopilotBlock | null;
  mutedUntil: string | null;
  mutedReason: string | null;
  /** The earliest time the next review can happen; `null` while reviews are switched off or never scheduled. */
  nextEligibleAt: string | null;
  quietRuns: number;
  /** The latest run of any kind: a review, a failure, or a check that found nothing changed. */
  lastAttempt: { at: string; status: string; error: string | null } | null;
  /** The latest review that finished, with what it found. A later quiet or failed run does not replace it. */
  lastReview: { at: string; preview: boolean; findings: GroupAgentFinding[] } | null;
  modeChange: { at: string | null; reason: string } | null;
}

const SEVERITY_ORDER: Record<FindingSeverity, number> = { CRITICAL: 0, WARNING: 1, INFO: 2 };

interface StagedFindingRow {
  stagedId: string;
  severity: FindingSeverity;
  category: FindingCategory;
  headline: string;
  detail: string;
}

export async function getGroupCopilotStatus(
  groupId: string,
  agencyId: string,
  client: Db,
  privileged: Db,
  viewer: { canSeeRunErrors: boolean },
  now: Date = new Date(),
): Promise<GroupCopilotStatus> {
  const runs = () =>
    privileged
      .from("departure_ops_runs")
      .select("id, status, created_at, error")
      .eq("agency_id", agencyId)
      .eq("departure_group_id", groupId);

  const [settings, state, latest, reviewed, agencyChange, groupChange] = await Promise.all([
    privileged.from("ai_settings").select("departure_ops_enabled, departure_ops_mode").eq("agency_id", agencyId).maybeSingle(),
    privileged
      .from("departure_group_agent_state")
      .select("mode, next_run_at, consecutive_noop_runs, suppressed_until, suppressed_reason")
      .eq("agency_id", agencyId)
      .eq("departure_group_id", groupId)
      .maybeSingle(),
    runs().order("created_at", { ascending: false }).limit(1),
    runs().eq("status", "OK").order("created_at", { ascending: false }).limit(1),
    // Read apart from the switches above, so a database that has not had the reason columns added yet
    // loses only the reason.
    privileged.from("ai_settings").select("departure_ops_mode_changed_at, departure_ops_mode_reason").eq("agency_id", agencyId).maybeSingle(),
    privileged
      .from("departure_group_agent_state")
      .select("mode_changed_at, mode_change_reason")
      .eq("agency_id", agencyId)
      .eq("departure_group_id", groupId)
      .maybeSingle(),
  ]);

  const agency = settings.data as { departure_ops_enabled: boolean; departure_ops_mode: DepartureOpsAgencyMode } | null;
  const group = state.data as {
    mode: DepartureOpsMode;
    next_run_at: string;
    consecutive_noop_runs: number;
    suppressed_until: string | null;
    suppressed_reason: string | null;
  } | null;

  const { mode, blockedBy } = resolveCopilotMode(
    {
      agencyEnabled: agency?.departure_ops_enabled ?? false,
      agencyMode: agency?.departure_ops_mode ?? "SHADOW",
      groupMode: group?.mode ?? null,
      suppressedUntil: group?.suppressed_until ?? null,
    },
    now,
  );

  const mutedUntil = blockedBy === "MUTED" ? (group?.suppressed_until ?? null) : null;
  let nextEligibleAt: string | null = null;
  if (group && blockedBy === null) nextEligibleAt = group.next_run_at;
  // A muted group is looked at again at the later of its mute ending and its schedule.
  if (group && mutedUntil && mode !== "OFF") {
    nextEligibleAt = Date.parse(group.next_run_at) > Date.parse(mutedUntil) ? group.next_run_at : mutedUntil;
  }

  const groupReason = groupChange.data as { mode_changed_at: string | null; mode_change_reason: string | null } | null;
  const agencyReason = agencyChange.data as { departure_ops_mode_changed_at: string | null; departure_ops_mode_reason: string | null } | null;
  const inherits = !group || group.mode === "INHERIT";
  const modeChange = inherits
    ? agencyReason?.departure_ops_mode_reason
      ? { at: agencyReason.departure_ops_mode_changed_at, reason: agencyReason.departure_ops_mode_reason }
      : null
    : groupReason?.mode_change_reason
      ? { at: groupReason.mode_changed_at, reason: groupReason.mode_change_reason }
      : null;

  type RunRow = { id: string; status: string; created_at: string; error: string | null };
  const attempt = ((latest.data ?? []) as RunRow[])[0];
  const review = ((reviewed.data ?? []) as RunRow[])[0];

  return {
    mode,
    blockedBy,
    mutedUntil,
    mutedReason: mutedUntil ? (group?.suppressed_reason ?? null) : null,
    nextEligibleAt,
    quietRuns: group?.consecutive_noop_runs ?? 0,
    lastAttempt: attempt
      ? { at: attempt.created_at, status: attempt.status, error: viewer.canSeeRunErrors ? attempt.error : null }
      : null,
    lastReview: review ? await loadReview(review, client, privileged) : null,
    modeChange,
  };
}

async function loadReview(
  run: { id: string; created_at: string },
  client: Db,
  privileged: Db,
): Promise<NonNullable<GroupCopilotStatus["lastReview"]>> {
  const [saved, previewed] = await Promise.all([
    client
      .from("departure_group_agent_findings")
      .select("id, severity, category, headline, detail")
      .eq("agent_run_id", run.id),
    privileged.from("departure_ops_run_previews").select("preview").eq("run_id", run.id).maybeSingle(),
  ]);
  const preview = (previewed.data as { preview: { findings?: StagedFindingRow[] } } | null)?.preview;
  const findings: GroupAgentFinding[] = preview
    ? (preview.findings ?? []).map(({ stagedId, severity, category, headline, detail }) => ({ id: stagedId, severity, category, headline, detail }))
    : ((saved.data ?? []) as GroupAgentFinding[]);

  return {
    at: run.created_at,
    preview: !!preview,
    findings: findings.sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]),
  };
}
