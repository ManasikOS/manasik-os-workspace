/**
 * The one place that decides what Manasik Copilot may do on a group. The scheduler asks it whether to
 * review at all, the commit step asks it whether anything may be written, and the Agent tab shows its
 * answer. Pure, so all three (and the browser) agree.
 */

import type { DepartureOpsAgencyMode, DepartureOpsMode } from "@/lib/agent/kernel/proposals/types";

export type CopilotBlock = "AGENCY_DISABLED" | "MUTED" | "MODE_OFF";

export interface CopilotModeInput {
  agencyEnabled: boolean;
  agencyMode: DepartureOpsAgencyMode;
  /** The group's override. `null` when the group has no state row yet. */
  groupMode: DepartureOpsMode | null;
  suppressedUntil: string | null;
}

export interface CopilotModeResult {
  /** The mode that applies to this group, before the agency switch and mute. */
  mode: DepartureOpsAgencyMode;
  /** Why no review runs, or `null` when reviews run. */
  blockedBy: CopilotBlock | null;
  /** True only when a finished review may write tasks, readiness records, findings and approvals. */
  canWrite: boolean;
}

export function resolveCopilotMode(input: CopilotModeInput, now: Date = new Date()): CopilotModeResult {
  const mode = !input.groupMode || input.groupMode === "INHERIT" ? input.agencyMode : input.groupMode;
  const muted = !!input.suppressedUntil && Date.parse(input.suppressedUntil) > now.getTime();

  const blockedBy: CopilotBlock | null = !input.agencyEnabled
    ? "AGENCY_DISABLED"
    : muted
      ? "MUTED"
      : mode === "OFF"
        ? "MODE_OFF"
        : null;

  // An allow-list: Shadow, Off and any value added later write nothing.
  return { mode, blockedBy, canWrite: blockedBy === null && (mode === "PROPOSE" || mode === "ACTIVE") };
}
