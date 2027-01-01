/**
 * The Dashboard's work queues — pure, client-safe. Nothing here defines a new
 * problem: the exceptions are the Operations snapshot's own departure blockers,
 * with the owner, deadline and deep link they already carry.
 */

import { departureNotRecorded } from "@/app/(main)/departure-groups/booking-intake";
import type { StaffRole } from "@/lib/access/departure-groups-access";
import { COLOMBO_TZ } from "@/lib/date";
import { dateLocale, ENGLISH_DASHBOARD_TEXT, type DashboardText } from "@/lib/data/dashboard/dashboard-text";
import type { AttentionItem, LeadAttentionMetric } from "@/lib/types/dashboard";
import type { OperationsBlocker, OperationsGroupSummary } from "@/lib/types/operations";

export const ATTENTION_LIMIT = 5;

/** A group that has not left and can still be worked on. */
const BEFORE_DEPARTURE: ReadonlySet<string> = new Set(["PLANNING", "PREPARING", "READY_TO_DEPART"]);

export function isAwaitingDeparture(group: OperationsGroupSummary): boolean {
  return BEFORE_DEPARTURE.has(group.groupStatus) && group.daysUntilDeparture >= 0;
}

/** The scheduled date has passed, but nobody has recorded the departure. */
export function needsDepartureRecord(group: OperationsGroupSummary): boolean {
  return departureNotRecorded(group as Parameters<typeof departureNotRecorded>[0]);
}

/** A specialist role sees its own team's exceptions; `null` means all of them. */
const ROLE_DOMAINS: Partial<Record<StaffRole, readonly string[]>> = {
  VISA: ["VISA"],
  FINANCE: ["FINANCE"],
  MARKETING: [],
};

export function blockersForRole(group: OperationsGroupSummary, role: StaffRole): OperationsBlocker[] {
  const domains = ROLE_DOMAINS[role];
  return group.blockers
    .filter((b) => !domains || domains.includes(b.domain))
    .sort(compareBlockers);
}

function compareBlockers(a: OperationsBlocker, b: OperationsBlocker): number {
  return (
    Number(b.overdue) - Number(a.overdue) ||
    Number(b.urgency === "CRITICAL") - Number(a.urgency === "CRITICAL") ||
    (a.dueAt ?? "9999").localeCompare(b.dueAt ?? "9999") ||
    a.daysUntilDeparture - b.daysUntilDeparture
  );
}

export function departsIn(days: number, text: DashboardText = ENGLISH_DASHBOARD_TEXT): string {
  return days === 0 ? text.t("departsToday") : text.t("departsIn", { count: days });
}

export function deadlineLabel(blocker: Pick<OperationsBlocker, "dueAt" | "overdue" | "daysUntilDeparture">, text: DashboardText = ENGLISH_DASHBOARD_TEXT): string {
  if (!blocker.dueAt) return departsIn(blocker.daysUntilDeparture, text);
  const day = new Intl.DateTimeFormat(dateLocale(text.locale, "en-GB"), { day: "2-digit", month: "short", timeZone: COLOMBO_TZ }).format(new Date(blocker.dueAt));
  return text.t(blocker.overdue ? "overdueSince" : "due", { day });
}

const LEAD_LINKS: Record<string, { problem: string; action: string; href: string }> = {
  "lat-unassigned": { problem: "noOwner", action: "assign", href: "/leads?view=Unassigned%20Leads" },
  "lat-not-contacted": { problem: "notContacted", action: "contact", href: "/leads" },
};

/**
 * One row per departure (its most pressing blocker, plus how many more), then
 * the inquiry and refund queues, which belong to no one group.
 */
export function buildAttentionItems(input: {
  groups: OperationsGroupSummary[];
  role: StaffRole;
  leadItems: LeadAttentionMetric[];
  refundsPending: number | null;
}, text: DashboardText = ENGLISH_DASHBOARD_TEXT): AttentionItem[] {
  const groupRows = input.groups
    .filter(isAwaitingDeparture)
    .map((group) => blockersForRole(group, input.role))
    .filter((blockers) => blockers.length > 0)
    .sort((a, b) => compareBlockers(a[0], b[0]))
    .map(([top, ...rest]): AttentionItem => ({
      id: top.id,
      record: top.groupName,
      problem: top.title,
      deadline: deadlineLabel(top, text),
      owner: top.owner,
      action: top.actionLabel,
      href: top.href,
      tone: top.overdue || top.urgency === "CRITICAL" ? "danger" : "warning",
      more: rest.length,
    }));

  // Inquiries are sales work; other desks have no use for that queue.
  const sellsInquiries = input.role === "ADMIN" || input.role === "CEO" || input.role === "MARKETING";
  const queueRows: AttentionItem[] = (sellsInquiries ? input.leadItems : [])
    .filter((item) => item.count > 0 && LEAD_LINKS[item.id])
    .map((item) => ({
      id: item.id,
      record: text.t("inquiries", { count: item.count }),
      problem: text.t(LEAD_LINKS[item.id].problem),
      deadline: null,
      owner: null,
      action: text.t(LEAD_LINKS[item.id].action),
      href: LEAD_LINKS[item.id].href,
      tone: "warning",
      more: 0,
    }));

  if (input.refundsPending && (input.role === "ADMIN" || input.role === "FINANCE")) {
    queueRows.push({
      id: "refunds-pending",
      record: text.t("refunds", { count: input.refundsPending }),
      problem: text.t("awaitingApprovalLower"),
      deadline: null,
      owner: null,
      action: text.t("review"),
      href: "/finance?view=receivables&subview=adjustments",
      tone: "warning",
      more: 0,
    });
  }

  // Keep a place for the queues so a busy departure list cannot hide them.
  const kept = queueRows.slice(0, 2);
  return [...groupRows.slice(0, ATTENTION_LIMIT - kept.length), ...kept];
}
