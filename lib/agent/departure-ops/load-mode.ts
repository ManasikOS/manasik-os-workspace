import "server-only";

import type { DepartureOpsContext } from "@/lib/agent/departure-ops/context";
import { resolveCopilotMode, type CopilotModeResult } from "@/lib/agent/departure-ops/mode";
import type { DepartureOpsAgencyMode, DepartureOpsMode } from "@/lib/agent/kernel/proposals/types";

/** Reads the switches as they are now. A read that fails throws, so an unknown mode never writes. */
export async function loadCopilotMode(ctx: DepartureOpsContext): Promise<CopilotModeResult> {
  const [settings, state] = await Promise.all([
    ctx.db.from("ai_settings").select("departure_ops_enabled, departure_ops_mode").eq("agency_id", ctx.agencyId).maybeSingle(),
    ctx.db.from("departure_group_agent_state").select("mode, suppressed_until").eq("departure_group_id", ctx.groupId).maybeSingle(),
  ]);
  if (settings.error) throw new Error(`Failed to read Copilot settings: ${settings.error.message}`);
  if (state.error) throw new Error(`Failed to read Copilot group state: ${state.error.message}`);

  const agency = settings.data as { departure_ops_enabled: boolean; departure_ops_mode: DepartureOpsAgencyMode } | null;
  const group = state.data as { mode: DepartureOpsMode; suppressed_until: string | null } | null;

  return resolveCopilotMode({
    agencyEnabled: agency?.departure_ops_enabled ?? false,
    agencyMode: agency?.departure_ops_mode ?? "SHADOW",
    groupMode: group?.mode ?? null,
    suppressedUntil: group?.suppressed_until ?? null,
  });
}
