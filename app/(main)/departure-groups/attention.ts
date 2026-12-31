import type { DepartureGroupBlocker, DepartureGroupTabId } from "./types";

type RankedBlocker = Omit<DepartureGroupBlocker, "recordIds" | "deadline">;

const URGENCY_ORDER = { OVERDUE: 0, DUE_SOON: 1, EARLY_WARNING: 2, UPCOMING: 3 };

export function blockerUrgencyLabel(blocker: RankedBlocker): string {
  if (blocker.urgency === "OVERDUE") return "Overdue";
  if (blocker.urgency === "DUE_SOON") return "Due soon";
  if (blocker.urgency === "EARLY_WARNING") return "Due within 7 days";
  return blocker.severity === "CRITICAL" ? "Critical" : "Warning";
}

export function compareBlockerUrgency(a: RankedBlocker, b: RankedBlocker): number {
  return (
    URGENCY_ORDER[a.urgency] - URGENCY_ORDER[b.urgency] ||
    Number(b.severity === "CRITICAL") - Number(a.severity === "CRITICAL") ||
    a.urgencyAt - b.urgencyAt ||
    b.affectedCount - a.affectedCount
  );
}

export function findDepartureBlocker(
  blockers: DepartureGroupBlocker[],
  tab: DepartureGroupTabId,
  id: string | null,
): DepartureGroupBlocker | undefined {
  return blockers.find((blocker) => blocker.id === id && blocker.tab === tab);
}

export function departureBlockerHref(groupId: string, blocker: Pick<RankedBlocker, "tab" | "id">): string {
  const params = new URLSearchParams({ tab: blocker.tab, blocker: blocker.id });
  return `/departure-groups/${encodeURIComponent(groupId)}?${params}`;
}
