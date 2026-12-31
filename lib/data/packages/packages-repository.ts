import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";

import { getSessionUser } from "@/lib/dal";
import type { StaffRole } from "@/lib/access/departure-groups-access";
import {
  computeListStepGaps,
  listCompletenessPercent,
} from "@/lib/validations/packages";
import type { PackageListRow, PackageRow } from "@/lib/types/database";
import type { PackageActivityLog, PackageListItem } from "@/lib/types/packages";
import { fetchAllRows } from "@/lib/supabase/fetch-all-rows";
import { createClient } from "@/lib/supabase/server";

/**
 * Server-side read access for the Packages catalogue.
 *
 * Requires `supabase/migrations/20260812090000_packages_module_v2.sql` to
 * have been applied — it depends on the generated `*_count`/`itinerary_days`
 * columns and the `package_usage` view that migration adds. Every query here
 * selects a narrow, explicit column list; nothing in this file ever selects
 * `itinerary`, `payment_milestones`, or any other JSONB body for a list of
 * packages (that is the whole point of the rewrite — see
 * docs/modules/packages-module-implementation-plan.md, finding F1).
 *
 * `listPackages` fetches the whole (role-scoped) catalogue in one query,
 * archived rows included — the same shape as `listDepartureGroups` in
 * `lib/data/departure-groups/departure-groups.ts`. Filtering, search, sort and pagination all
 * happen client-side in `packages-list.tsx` against that one array, so
 * changing a filter is a local re-render instead of a server round trip.
 * Only *what a role may see at all* (the Marketing visibility rule below)
 * stays a SQL predicate — that is an access-control boundary, not a UI
 * concern, so it cannot be enforced client-side.
 */

/**
 * Every read here is for rendering, so the locally verified session is enough (`getSessionUser`); Server Actions still use `requireUser()`.
 * A failed query throws, so `error.tsx` shows — an empty result would look like "nothing there".
 */
async function requireReader(): Promise<void> {
  if (!(await getSessionUser())) redirect("/login");
}

interface PackageListWithUsageRow extends PackageListRow {
  group_count: number;
  live_group_count: number;
  seats_booked: number;
  seats_capacity: number;
}

function toPackageListItem(row: PackageListWithUsageRow): PackageListItem {
  const missing = computeListStepGaps(row);

  return {
    id: row.id,
    code: row.internal_code || row.id.slice(0, 8).toUpperCase(),
    title: row.title || "Untitled package",
    journeyType: row.journey_type,
    category: row.category,
    packageCategory: row.package_category,
    branch: row.branch,
    status: row.status,
    visibility: row.visibility,
    featured: row.featured,
    durationDays: row.days,
    durationNights: row.nights,
    durationLabel: row.duration,
    itineraryDays: row.itinerary_days ?? 0,
    completeness: listCompletenessPercent(missing),
    missingSteps: missing,
    groupCount: row.group_count ?? 0,
    liveGroupCount: row.live_group_count ?? 0,
    seatsBooked: row.seats_booked ?? 0,
    seatsCapacity: row.seats_capacity ?? 0,
    archived: !!row.archived_at,
    updatedAt: row.updated_at,
    ownerId: row.owner_id,
  };
}

/**
 * Fetches the whole role-scoped catalogue — archived packages included,
 * usage counts joined in — as one RPC call.
 * `supabase/migrations/20261010090000_packages_list_with_usage_rpc.sql`
 * replaced the old list-query-plus-`.in(ids)`-usage-query pattern: that
 * second query put every package id from the first query into the request
 * URL, which silently failed (and was silently swallowed) once a catalogue
 * had a few hundred rows — see docs/modules/packages-production-readiness-plan.md,
 * finding F1. `packages-list.tsx` splits the result into the active and
 * archived lists and does every filter/search/sort/pagination operation
 * over this array in the browser.
 */
export const listPackages = cache(
  async (role: StaffRole, currentUserId: string | null): Promise<PackageListItem[]> => {
    await requireReader();
    const supabase = createClient(await cookies());

    const { data, error } = await fetchAllRows<PackageListWithUsageRow, { message: string }>((from, to) =>
      supabase
        .rpc("list_packages_with_usage", { p_role: role, p_current_user_id: currentUserId })
        .order("updated_at", { ascending: false })
        .order("id", { ascending: true })
        .range(from, to),
    );
    if (error) throw new Error(`Could not load packages: ${error.message}`);

    const rows = data ?? [];
    return rows.map(toPackageListItem);
  },
);

export interface PackageFromPrice {
  amount: number;
  currency: string;
}

/** The cheapest price in each currency, in currency order. */
export function cheapestPerCurrency(prices: readonly PackageFromPrice[]): PackageFromPrice[] {
  const cheapest = new Map<string, number>();
  for (const { amount, currency } of prices) {
    cheapest.set(currency, Math.min(amount, cheapest.get(currency) ?? amount));
  }
  return [...cheapest].map(([currency, amount]) => ({ amount, currency })).sort((a, b) => a.currency.localeCompare(b.currency));
}

export interface PackageUsageSummary {
  groupCount: number;
  liveGroupCount: number;
  seatsBooked: number;
  seatsCapacity: number;
  /**
   * The cheapest quad-occupancy price across this package's LIVE departure
   * groups (`departure_group_pricing`), one per currency because amounts in
   * different currencies cannot be compared. Empty when none are priced yet.
   * Replaces reading `packages.quad_price`/`packages.currency` directly —
   * those columns have been deprecated and null for every package created
   * since pricing moved to the departure-group level (see
   * docs/architecture/package-departure-architecture-master-plan.md), so the detail
   * page's "Price from" tile was showing "—" for every real package
   * (finding B8/D1 in docs/modules/packages-production-readiness-plan.md). Mirrors
   * the same "cheapest live departure wins" rule `loadLeadPackages()` in
   * lib/data/leads/leads-repository.ts already applies.
   */
  fromPrices: PackageFromPrice[];
}

interface PackageGroupRow {
  id: string;
  group_name: string;
  group_code: string;
  departure_date: string;
  group_status: string;
  sales_status: string;
  booked_seats: number;
  capacity: number;
  archived: boolean;
  departure_group_pricing:
    | { quad_price: number | null; currency: string }
    | { quad_price: number | null; currency: string }[]
    | null;
}

const groupPricing = (row: PackageGroupRow) =>
  Array.isArray(row.departure_group_pricing) ? row.departure_group_pricing[0] : row.departure_group_pricing;

/** One read of a package's departure groups, shared by the usage tiles and the Groups tab. */
const fetchPackageGroups = cache(async (packageId: string): Promise<PackageGroupRow[]> => {
  const supabase = createClient(await cookies());
  const { data, error } = await supabase
    .from("departure_groups")
    .select(
      "id, group_name, group_code, departure_date, group_status, sales_status, booked_seats, capacity, archived, departure_group_pricing(quad_price, currency)",
    )
    .eq("package_template_id", packageId)
    .order("departure_date", { ascending: false });

  if (error) throw new Error(`Could not load this package's departure groups: ${error.message}`);
  return (data ?? []) as unknown as PackageGroupRow[];
});

/** Group statuses whose price is no longer on offer. */
const NOT_ON_OFFER: ReadonlySet<string> = new Set(["CANCELLED", "COMPLETED", "CLOSED"]);

/** Counts and seat totals match the `package_usage` view; computed here so the detail page reads the groups once. */
export const getPackageUsage = cache(
  async (packageId: string): Promise<PackageUsageSummary> => {
    await requireReader();
    const rows = await fetchPackageGroups(packageId);

    const prices: PackageFromPrice[] = [];
    for (const row of rows) {
      if (row.archived || NOT_ON_OFFER.has(row.group_status)) continue;
      const pricing = groupPricing(row);
      if (!pricing || pricing.quad_price === null) continue;
      prices.push({ amount: Number(pricing.quad_price), currency: pricing.currency });
    }

    const live = rows.filter((row) => !row.archived && !NOT_ON_OFFER.has(row.group_status));
    return {
      groupCount: rows.length,
      liveGroupCount: live.length,
      seatsBooked: live.reduce((sum, row) => sum + row.booked_seats, 0),
      seatsCapacity: live.reduce((sum, row) => sum + row.capacity, 0),
      fromPrices: cheapestPerCurrency(prices),
    };
  },
);

export interface DepartureGroupUsingPackage {
  id: string;
  groupName: string;
  groupCode: string;
  departureDate: string;
  groupStatus: string;
  salesStatus: string;
  bookedSeats: number;
  capacity: number;
  archived: boolean;
  /** The currency the group is priced in; null when it has no pricing yet. */
  currency: string | null;
  /**
   * From `departure_group_payment_summaries.expected_revenue` — sum of `total_booking_value` across this group's bookings. Same definition Reports uses for package profitability.
   * `null` when the caller may not see finance figures (no `viewInternalFinance`): the figure is then not even fetched.
   */
  expectedRevenue: number | null;
}

export const listDepartureGroupsForPackage = cache(
  async (packageId: string, includeRevenue: boolean): Promise<DepartureGroupUsingPackage[]> => {
    await requireReader();
    const rows = await fetchPackageGroups(packageId);

    // Revenue per group — same view Reports' package-profitability figure
    // reads (`buildPackageProfitability()` in lib/data/reports/reports-finance.ts),
    // not a per-group price × seats estimate, so the two screens can never
    // disagree about what "revenue" means for the same group.
    const revenueByGroup = new Map<string, number>();
    if (includeRevenue && rows.length > 0) {
      const supabase = createClient(await cookies());
      const { data: summaryRows, error } = await supabase
        .from("departure_group_payment_summaries")
        .select("departure_group_id, expected_revenue")
        .in("departure_group_id", rows.map((r) => r.id));
      if (error) throw new Error(`Could not load group revenue: ${error.message}`);
      for (const s of (summaryRows ?? []) as {
        departure_group_id: string;
        expected_revenue: number;
      }[]) {
        revenueByGroup.set(s.departure_group_id, s.expected_revenue);
      }
    }

    return rows.map((row) => ({
      id: row.id,
      groupName: row.group_name,
      groupCode: row.group_code,
      departureDate: row.departure_date,
      groupStatus: row.group_status,
      salesStatus: row.sales_status,
      bookedSeats: row.booked_seats,
      capacity: row.capacity,
      archived: row.archived,
      currency: groupPricing(row)?.currency ?? null,
      expectedRevenue: includeRevenue ? (revenueByGroup.get(row.id) ?? 0) : null,
    }));
  },
);

/** Full row for the detail screen. */
export const getPackageDetail = cache(
  async (packageId: string): Promise<PackageRow | null> => {
    await requireReader();

    const supabase = createClient(await cookies());
    const { data, error } = await supabase
      .from("packages")
      .select("*")
      .eq("id", packageId)
      .maybeSingle();

    if (error) {
      throw new Error(`Could not load package: ${error.message}`);
    }
    if (!data) return null;

    return data as PackageRow;
  },
);

/**
 * Lifecycle transition history from `package_activity_logs` (written only by
 * the five lifecycle RPCs — see
 * supabase/migrations/20261006090000_packages_lifecycle_phase1.sql). Shown
 * as the detail page's Activity tab. Capped at 100 rows — a package changes
 * lifecycle state at most a handful of times a month, so unlike Departure
 * Groups' activity log (which logs every field edit and can run to
 * thousands of rows) this never needs "load more" pagination in practice.
 */
export const getPackageActivity = cache(
  async (packageId: string): Promise<PackageActivityLog[]> => {
    await requireReader();
    const supabase = createClient(await cookies());
    const { data, error } = await supabase
      .from("package_activity_logs")
      .select("id, actor_name_snapshot, action_type, before_status, after_status, reason, message, created_at")
      .eq("package_id", packageId)
      .order("created_at", { ascending: false })
      .limit(100);

    if (error) throw new Error(`Could not load package activity: ${error.message}`);

    return (
      (data ?? []) as {
        id: string;
        actor_name_snapshot: string;
        action_type: PackageActivityLog["actionType"];
        before_status: PackageActivityLog["beforeStatus"];
        after_status: PackageActivityLog["afterStatus"];
        reason: string | null;
        message: string;
        created_at: string;
      }[]
    ).map((row) => ({
      id: row.id,
      actorName: row.actor_name_snapshot,
      actionType: row.action_type,
      beforeStatus: row.before_status,
      afterStatus: row.after_status,
      reason: row.reason,
      message: row.message,
      createdAt: row.created_at,
    }));
  },
);

/* ── Reviewed changes to a live package (TASK-043) ───────────────────────── */

export type PackageChangeRequestStatus =
  | "PENDING"
  | "APPROVED"
  | "APPLIED"
  | "REJECTED"
  | "WITHDRAWN"
  | "EXPIRED"
  | "SUPERSEDED";

/** One column of a request: what it was, what it would become, and its tier (1 money & contract, 2 bookings & operations). */
export interface PackageChangeRequestColumn {
  old: unknown;
  new: unknown;
  tier: 1 | 2;
}

export interface PackageChangeRequest {
  id: string;
  packageId: string;
  packageTitle: string;
  packageCode: string;
  status: PackageChangeRequestStatus;
  highestTier: 1 | 2;
  changes: Record<string, PackageChangeRequestColumn>;
  reason: string;
  requestedBy: string | null;
  requestedByName: string;
  approvalRequired: boolean;
  decidedByName: string | null;
  decisionNote: string | null;
  decidedAt: string | null;
  createdAt: string;
  expiresAt: string;
}

interface PackageChangeRequestRow {
  id: string;
  package_id: string;
  status: PackageChangeRequestStatus;
  highest_tier: 1 | 2;
  changes: Record<string, PackageChangeRequestColumn>;
  reason: string;
  requested_by: string | null;
  requested_by_name: string;
  approval_required: boolean;
  decided_by_name: string | null;
  decision_note: string | null;
  decided_at: string | null;
  created_at: string;
  expires_at: string;
  packages: { title: string | null; internal_code: string | null } | null;
}

const CHANGE_REQUEST_COLUMNS =
  "id, package_id, status, highest_tier, changes, reason, requested_by, requested_by_name, approval_required, decided_by_name, decision_note, decided_at, created_at, expires_at, packages:package_id ( title, internal_code )";

function toPackageChangeRequest(row: PackageChangeRequestRow): PackageChangeRequest {
  return {
    id: row.id,
    packageId: row.package_id,
    packageTitle: row.packages?.title || "Untitled package",
    packageCode: row.packages?.internal_code || "",
    status: row.status,
    highestTier: row.highest_tier,
    changes: row.changes,
    reason: row.reason,
    requestedBy: row.requested_by,
    requestedByName: row.requested_by_name,
    approvalRequired: row.approval_required,
    decidedByName: row.decided_by_name,
    decisionNote: row.decision_note,
    decidedAt: row.decided_at,
    createdAt: row.created_at,
    expiresAt: row.expires_at,
  };
}

/**
 * Changes waiting for approval, newest first — for one package, or (no id) every package the caller can read. A request whose 14 days have passed is
 * left out here; the database marks it EXPIRED the next time anyone tries to decide it.
 */
export const listPendingPackageChanges = cache(async (packageId?: string): Promise<PackageChangeRequest[]> => {
  await requireReader();
  const supabase = createClient(await cookies());

  let query = supabase
    .from("package_change_requests")
    .select(CHANGE_REQUEST_COLUMNS)
    .eq("status", "PENDING")
    .gt("expires_at", new Date().toISOString())
    .order("created_at", { ascending: false })
    .limit(100);
  if (packageId) query = query.eq("package_id", packageId);

  const { data, error } = await query;
  if (error) throw new Error(`Could not load changes waiting for approval: ${error.message}`);
  return ((data ?? []) as unknown as PackageChangeRequestRow[]).map(toPackageChangeRequest);
});

/** The most recent decided or applied requests for one package, for the Activity tab. */
export const listPackageChangeHistory = cache(async (packageId: string): Promise<PackageChangeRequest[]> => {
  await requireReader();
  const supabase = createClient(await cookies());
  const { data, error } = await supabase
    .from("package_change_requests")
    .select(CHANGE_REQUEST_COLUMNS)
    .eq("package_id", packageId)
    .neq("status", "PENDING")
    .order("created_at", { ascending: false })
    .limit(50);
  if (error) throw new Error(`Could not load package change history: ${error.message}`);
  return ((data ?? []) as unknown as PackageChangeRequestRow[]).map(toPackageChangeRequest);
});
