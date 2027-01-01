/**
 * Role → block presence and order for the whole Dashboard
 * (docs/modules/dashboard-role-blocks-spec.md §2,
 * docs/modules/dashboard-module-implementation-plan.md §4.2).
 *
 * Pure, client-safe, no I/O — a role never sees a block because it is
 * missing from its entry here, but *whether it may* is decided by
 * `BLOCK_GATES` (lib/access/dashboard-access.ts) from capabilities, and
 * whether its data is fetched or gated is decided by
 * `lib/data/dashboard/dashboard-repository.ts`. This file only decides which blocks a
 * role's page prefers, and in what order.
 *
 * A custom role has no entry of its own: `StaffRole` is its *base* role, so
 * it starts from that role's preset and `visibleBlocks()` then prunes it to
 * what its saved permissions allow.
 */

import type { StaffRole } from "@/lib/access/departure-groups-access";

/**
 * Runtime list of every block id — `BLOCK_GATES` is a `Record` over this
 * union, so a block cannot be added here without also declaring who may see
 * it. "revenue-trend" renders Revenue Trend stacked above Receivables Aging
 * as one grid cell — see page.tsx's `renderDashboardPanels`.
 */
export const DASHBOARD_PANEL_IDS = [
  "kpis",
  "revenue-trend", // revenue trend and receivables aging
  "attention-rail",
  "upcoming-departures",
  "seat-fill-pace",
  "collections",
  "pipeline",
  "visa-queue",
  "document-review",
  "my-day",
  "approvals",
  "quotes-expiring",
  "supplier-payables",
  "payroll-cost",
  "pay-runs",
  "earnings",
] as const;

export type DashboardPanelId = (typeof DASHBOARD_PANEL_IDS)[number];

/** One shape for every role: stat tiles, then charts where the role has them, then the work lists. */
export const DASHBOARD_LAYOUTS: Record<StaffRole, DashboardPanelId[]> = {
  ADMIN: ["kpis", "revenue-trend", "attention-rail", "my-day", "collections", "pipeline", "upcoming-departures", "approvals"],
  CEO: ["kpis", "revenue-trend", "attention-rail", "collections", "upcoming-departures"],
  FINANCE: ["kpis", "revenue-trend", "collections", "my-day", "supplier-payables", "attention-rail"],
  MARKETING: ["kpis", "pipeline", "quotes-expiring", "attention-rail", "my-day", "seat-fill-pace"],
  OPERATIONS: ["kpis", "visa-queue", "document-review", "upcoming-departures", "my-day", "attention-rail", "approvals"],
  VISA: ["kpis", "visa-queue", "document-review", "attention-rail", "my-day", "upcoming-departures"],
  GUIDE: ["kpis", "upcoming-departures", "earnings", "my-day"],
  HR: ["kpis", "payroll-cost", "pay-runs", "my-day"],
};

export function resolveDashboardLayout(role: StaffRole): DashboardPanelId[] {
  return DASHBOARD_LAYOUTS[role] ?? DASHBOARD_LAYOUTS.GUIDE;
}

/**
 * KPI tiles (spec section 4). The row is the role's own list, filled in
 * order: a tile whose figure cannot be built for this person (its read was
 * gated off, or the tile has no builder yet) is skipped and the next one
 * takes the slot — never rendered as `0`.
 *
 * Ids without a builder are skipped until one lands (T5b); the lists are
 * data and are final.
 */
export type DashboardKpiId =
  | "new-inquiries"
  | "active-pilgrims"
  | "departing-30"
  | "collections-period"
  | "outstanding-balance"
  | "group-readiness"
  | "revenue"
  | "gross-margin"
  | "overdue-balance"
  | "refunds-pending"
  | "supplier-payments-due"
  | "open-quotes"
  | "quote-booking-rate"
  | "avg-seat-fill"
  | "groups-at-risk"
  | "open-tasks"
  | "supplier-confirmations-pending"
  | "visa-pending"
  | "docs-awaiting-review"
  | "my-open-tasks"
  | "my-groups"
  | "pay-awaiting"
  | "pay-paid-year"
  | "salary-bill"
  | "unpriced-trips";

/** One row of tiles never carries more than this — five-second readability, spec section 2. */
export const DASHBOARD_KPI_CAP = 6;

/** Four tiles where the role has them. The date selector moves only those that name a period. */
export const DASHBOARD_KPI_ORDER: Record<StaffRole, DashboardKpiId[]> = {
  ADMIN: ["revenue", "collections-period", "new-inquiries", "overdue-balance"],
  CEO: ["revenue", "collections-period", "gross-margin", "new-inquiries"],
  FINANCE: ["revenue", "collections-period", "overdue-balance", "outstanding-balance"],
  MARKETING: ["new-inquiries", "quote-booking-rate", "open-quotes", "avg-seat-fill"],
  OPERATIONS: ["departing-30", "open-tasks", "my-open-tasks", "supplier-confirmations-pending"],
  VISA: ["visa-pending", "docs-awaiting-review", "departing-30"],
  GUIDE: ["my-groups", "my-open-tasks"],
  HR: ["pay-awaiting", "pay-paid-year", "salary-bill", "unpriced-trips"],
};

export function resolveDashboardKpiOrder(role: StaffRole): DashboardKpiId[] {
  return DASHBOARD_KPI_ORDER[role] ?? DASHBOARD_KPI_ORDER.GUIDE;
}

/**
 * Shown when a person's role resolves to no renderable block at all - every
 * built-in preset opens with the KPI row, so today this needs a
 * hand-edited preset or a future block-level restriction, but a blank page
 * with no explanation is the one outcome we never want.
 */
export function emptyDashboardMessage(role: StaffRole): string {
  const label = role === "HR" ? role : role.charAt(0) + role.slice(1).toLowerCase();
  return `No dashboard blocks are available for the ${label} role. Ask an administrator to review your access.`;
}
