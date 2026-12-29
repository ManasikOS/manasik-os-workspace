/**
 * Supabase persistence for Leads.
 *
 * Same shape as `lib/data/departure-groups/departure-groups-repository.ts`: the module's rules
 * live in the pure `*InStore` mutators in `lib/data/leads/leads.ts`, which take a
 * `LeadStore` — plain arrays of rows — and mutate it in memory. This file is
 * the only place that talks to Postgres:
 *
 *   1. `loadLeadStore()` hydrates the store.
 *   2. The mutator runs unchanged against it.
 *   3. `persistLeadStore()` diffs against a pre-mutation snapshot and writes
 *      only what changed.
 *
 * `packages` and `sources` are reference data the leads module reads but does
 * not own — they are always loaded fresh and never appear in the diff.
 */

import { fetchAllRows } from "@/lib/supabase/fetch-all-rows";
import type { SupabaseClient } from "@supabase/supabase-js";

import type {
  LeadActivityRow,
  LeadCommunicationDraftRow,
  LeadCopilotContextRow,
  LeadCopilotDismissalRow,
  LeadNoteRow,
  LeadPackageRow,
  LeadQuoteRow,
  LeadRow,
  LeadSourceRow,
  StaffRow,
} from "@/lib/types/leads";

/* eslint-disable @typescript-eslint/no-explicit-any */
export type Db = SupabaseClient<any, any, any>;
type Row = Record<string, any>;
/* eslint-enable @typescript-eslint/no-explicit-any */

export class LeadPersistenceError extends Error {
  /** The Postgres / PostgREST error code (23505, 42501, PGRST…), kept for `describeLeadFailure`; never shown to a user. */
  readonly code: string | null;

  constructor(
    readonly table: string,
    readonly operation: "select" | "insert" | "update" | "delete",
    cause: unknown,
  ) {
    const detail =
      cause && typeof cause === "object" && "message" in cause
        ? String((cause as { message: unknown }).message)
        : String(cause);
    super(`Leads: ${operation} on ${table} failed — ${detail}`);
    this.name = "LeadPersistenceError";
    const code = cause && typeof cause === "object" && "code" in cause ? (cause as { code: unknown }).code : null;
    this.code = typeof code === "string" ? code : null;
  }
}

export interface LeadStore {
  leads: LeadRow[];
  activity: LeadActivityRow[];
  notes: LeadNoteRow[];
  quotes: LeadQuoteRow[];
  /** Manasik Sales Intelligence — approved intent + selected offer per lead. */
  copilotContexts: LeadCopilotContextRow[];
  copilotDismissals: LeadCopilotDismissalRow[];
  communicationDrafts: LeadCommunicationDraftRow[];
  /** Reference data — not diffed or written by this module. */
  packages: LeadPackageRow[];
  sources: LeadSourceRow[];
}

export function emptyLeadStore(): LeadStore {
  return {
    leads: [],
    activity: [],
    notes: [],
    quotes: [],
    copilotContexts: [],
    copilotDismissals: [],
    communicationDrafts: [],
    packages: [],
    sources: [],
  };
}

/** Narrows a read to one lead: `column` is `id` on `leads` and `lead_id` on the tables that hang off it. */
interface LeadScope { column: string; value: string }

/** Every row, page by page. `unique` breaks ties so no row is skipped or repeated between pages. */
function selectPaged(db: Db, table: string, order?: string, scope?: LeadScope, unique = "id") {
  return fetchAllRows((from, to) => {
    let query = db.from(table).select("*");
    if (scope) query = query.eq(scope.column, scope.value);
    if (order) query = query.order(order, { ascending: false });
    return query.order(unique).range(from, to);
  });
}

async function selectAll(db: Db, table: string, order?: string, scope?: LeadScope): Promise<Row[]> {
  const { data, error } = await selectPaged(db, table, order, scope);
  if (error) throw new LeadPersistenceError(table, "select", error);
  return (data ?? []) as Row[];
}

/**
 * Like `selectAll`, but a table that does not exist yet (its migration has
 * not been applied — Postgres 42P01, or PostgREST PGRST205 when the schema
 * cache has not caught up) reads as empty instead of taking the whole Leads
 * page down. Writes to it still fail loudly.
 */
async function selectOptional(db: Db, table: string, order?: string, scope?: LeadScope, unique?: string): Promise<Row[]> {
  const { data, error } = await selectPaged(db, table, order, scope, unique);
  if (error) {
    if (error.code === "42P01" || error.code === "PGRST205") return [];
    throw new LeadPersistenceError(table, "select", error);
  }
  return (data ?? []) as Row[];
}

/** Keeps the lower of two prices, treating `null` ("no departure has quoted this room type yet") as "no opinion" rather than as zero. */
function cheaperOf(current: number | null, next: number | null): number | null {
  if (next === null) return current;
  if (current === null) return next;
  return Math.min(current, next);
}

/**
 * Sellable packages, priced per room type. Falls back to the journey-type
 * baseline (`BASELINE_PRICE_LKR`) only where every room price is null — the
 * same rule `pricePerPerson()` in `lib/data/leads/leads.ts` already encodes.
 *
 * Room-occupancy prices moved off the package template onto each departure
 * group (`departure_group_pricing`) when pricing became a per-departure
 * fact — see docs/architecture/package-departure-architecture-master-plan.md. This used
 * to read `packages.quad_price` / `triple_price` / `double_price` /
 * `single_price` directly, which has been null for every package created
 * since that move, so every quote silently fell back to the flat
 * `BASELINE_PRICE_LKR` baseline regardless of what any real departure
 * actually charges — see docs/modules/packages-production-readiness-plan.md,
 * finding D1. The cheapest LIVE, sellable departure's price for each room
 * type is used instead, per package — the same "cheapest room wins" rule
 * this function already applied across room types on the old columns.
 */
async function loadLeadPackages(db: Db): Promise<LeadPackageRow[]> {
  const { data: packageRows, error: packageError } = await db
    .from("packages")
    .select("id, title, journey_type")
    .eq("status", "Open for Sale")
    .order("title", { ascending: true });

  if (packageError) throw new LeadPersistenceError("packages", "select", packageError);

  const packages = (packageRows ?? []) as { id: string; title: string; journey_type: string }[];
  if (packages.length === 0) return [];

  const packageIds = packages.map((row) => row.id);
  const { data: groupRows, error: groupError } = await db
    .from("departure_groups")
    .select(
      "package_template_id, departure_group_pricing(quad_price, triple_price, double_price, single_price, currency)",
    )
    .in("package_template_id", packageIds)
    .eq("archived", false)
    .not("group_status", "in", "(CANCELLED,COMPLETED,CLOSED)")
    .in("sales_status", ["SELLING", "LIMITED_AVAILABILITY", "WAITLIST"]);

  if (groupError) throw new LeadPersistenceError("departure_groups", "select", groupError);

  interface PackagePriceAgg {
    currency: string;
    quad: number | null;
    triple: number | null;
    double: number | null;
    single: number | null;
  }
  const byPackage = new Map<string, PackagePriceAgg>();

  for (const row of (groupRows ?? []) as Row[]) {
    const packageId = row.package_template_id as string | null;
    if (!packageId) continue;

    // The embedded one-to-one relation comes back as an object; some
    // PostgREST versions return a one-element array instead — accept both.
    const pricing = (Array.isArray(row.departure_group_pricing)
      ? row.departure_group_pricing[0]
      : row.departure_group_pricing) as Row | null | undefined;
    if (!pricing) continue;

    const agg: PackagePriceAgg = byPackage.get(packageId) ?? {
      currency: pricing.currency ?? "LKR",
      quad: null,
      triple: null,
      double: null,
      single: null,
    };
    const toNumber = (value: unknown) => (value === null || value === undefined ? null : Number(value));
    agg.quad = cheaperOf(agg.quad, toNumber(pricing.quad_price));
    agg.triple = cheaperOf(agg.triple, toNumber(pricing.triple_price));
    agg.double = cheaperOf(agg.double, toNumber(pricing.double_price));
    agg.single = cheaperOf(agg.single, toNumber(pricing.single_price));
    byPackage.set(packageId, agg);
  }

  return packages.map((row): LeadPackageRow => {
    const agg = byPackage.get(row.id);
    const roomPrices = [agg?.quad, agg?.triple, agg?.double, agg?.single].filter(
      (value): value is number => typeof value === "number",
    );

    return {
      id: row.id,
      name: row.title,
      journey_type: (row.journey_type === "Hajj"
        ? "HAJJ"
        : row.journey_type === "Early Registration"
          ? "EARLY_REGISTRATION"
          : "UMRAH") as LeadPackageRow["journey_type"],
      currency: agg?.currency ?? "LKR",
      quad_price: agg?.quad ?? null,
      triple_price: agg?.triple ?? null,
      double_price: agg?.double ?? null,
      single_price: agg?.single ?? null,
      price_per_person_lkr: roomPrices.length > 0 ? Math.min(...roomPrices) : 0,
    };
  });
}

export interface LoadLeadStoreOptions {
  /** Collections to hydrate. Omitted means everything — used by the list page. */
  only?: readonly (keyof LeadStore)[];
  /**
   * Read just this lead, and only its own rows in the per-lead collections. For an action that changes one lead: reading every lead, note and
   * quote of the agency to do that costs more with every lead the agency has. Packages and sources are not per-lead and load in full if asked for.
   */
  leadId?: string;
}

function initialsFor(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "—";
  return (parts[0][0] + (parts[1]?.[0] ?? "")).toUpperCase();
}

/**
 * Owner / follow-up-owner picker options — every active `staff_profiles` row
 * with a create/assign capability in this module (`ADMIN`, `MARKETING`; see
 * `lib/access/leads-access.ts`). Replaces the old hardcoded `LEAD_STAFF`
 * roster, which could assign a lead to a name that no longer has an account.
 */
export async function loadAssignableStaff(db: Db): Promise<StaffRow[]> {
  const { data, error } = await db
    .from("staff_profiles")
    .select("id, full_name")
    .in("role", ["ADMIN", "MARKETING"])
    .eq("status", "ACTIVE")
    .order("full_name", { ascending: true });
  if (error) throw new LeadPersistenceError("staff_profiles", "select", error);

  return ((data ?? []) as { id: string; full_name: string }[]).map((row) => ({
    id: row.id,
    name: row.full_name,
    initials: initialsFor(row.full_name),
  }));
}

/** What the duplicate warning shows about an existing lead. */
export interface DuplicateLeadSummary {
  id: string;
  reference: string;
  name: string;
  mobile: string;
  email: string | null;
  stage: LeadRow["stage"];
  assignedToName: string;
  interestedIn: string;
}

/** Escapes `%`, `_` and `\` so an email is matched as typed, not as a pattern. */
function escapeLikePattern(value: string): string {
  // `*` is PostgREST's alias for `%` in like / ilike; it must be escaped too.
  return value.replace(/[\\%_*]/g, (character) => `\\${character}`);
}

/**
 * Finds one existing lead for the same person with two narrow reads, instead of
 * loading every lead. `normalisedMobile` is the nine-digit subscriber number
 * (`normaliseMobile`), which is how `leads.mobile` is stored. Mobile wins over
 * email, as in `findDuplicateLead`. Reads go through the caller's client, so
 * row-level security keeps this to the agency's own leads.
 */
export async function findDuplicateLeadSummary(
  db: Db,
  normalisedMobile: string,
  email: string,
): Promise<{ lead: DuplicateLeadSummary; matchedOn: "mobile" | "email" } | null> {
  const columns = "id, reference, full_name, mobile, email, stage, assigned_to_name, interested_in";
  const toSummary = (row: Row): DuplicateLeadSummary => ({
    id: row.id,
    reference: row.reference,
    name: row.full_name,
    mobile: row.mobile,
    email: row.email ?? null,
    stage: row.stage,
    assignedToName: row.assigned_to_name ?? "Unassigned",
    interestedIn: row.interested_in ?? "",
  });

  if (normalisedMobile.length >= 9) {
    const { data, error } = await db.from("leads").select(columns).eq("mobile", normalisedMobile).limit(1);
    if (error) throw new LeadPersistenceError("leads", "select", error);
    if (data && data.length > 0) return { lead: toSummary(data[0] as Row), matchedOn: "mobile" };
  }

  const cleanEmail = email.trim();
  if (cleanEmail) {
    // Equality on the stored, lower-cased column — `ilike` would read `*` in the address as a wildcard and match the first lead on file.
    let { data, error } = await db.from("leads").select(columns).eq("email_normalised", cleanEmail.toLowerCase()).limit(1);
    // 42703: the column is not there yet (20270208090000 not applied) — fall back to the pattern match with every wildcard escaped.
    if (error && error.code === "42703") {
      ({ data, error } = await db.from("leads").select(columns).ilike("email", escapeLikePattern(cleanEmail)).limit(1));
    }
    if (error) throw new LeadPersistenceError("leads", "select", error);
    if (data && data.length > 0) return { lead: toSummary(data[0] as Row), matchedOn: "email" };
  }

  return null;
}

/**
 * Which of these nine-digit mobiles already belong to a lead, as `mobile → reference`. One narrow read per 200 numbers — the import checks a whole
 * file against the agency with it instead of trusting the browser's copy of the lead list.
 */
export async function findExistingLeadMobiles(db: Db, mobiles: string[]): Promise<Map<string, string>> {
  const found = new Map<string, string>();
  const unique = [...new Set(mobiles.filter((mobile) => mobile.length > 0))];
  for (let index = 0; index < unique.length; index += 200) {
    const { data, error } = await db.from("leads").select("mobile, reference").in("mobile", unique.slice(index, index + 200));
    if (error) throw new LeadPersistenceError("leads", "select", error);
    for (const row of (data ?? []) as { mobile: string; reference: string }[]) found.set(row.mobile, row.reference);
  }
  return found;
}

export async function loadLeadStore(
  db: Db,
  options: LoadLeadStoreOptions = {},
): Promise<LeadStore> {
  const wanted = new Set<keyof LeadStore>(
    options.only ?? [
      "leads",
      "activity",
      "notes",
      "quotes",
      "copilotContexts",
      "copilotDismissals",
      "communicationDrafts",
      "packages",
      "sources",
    ],
  );

  const ownRows = (column: string): LeadScope | undefined => (options.leadId ? { column, value: options.leadId } : undefined);

  const [leads, activity, notes, quotes, copilotContexts, copilotDismissals, communicationDrafts, packages, sources] =
    await Promise.all([
      wanted.has("leads") ? selectAll(db, "leads", "created_at", ownRows("id")) : Promise.resolve([]),
      wanted.has("activity") ? selectAll(db, "lead_activity", undefined, ownRows("lead_id")) : Promise.resolve([]),
      wanted.has("notes") ? selectAll(db, "lead_notes", undefined, ownRows("lead_id")) : Promise.resolve([]),
      wanted.has("quotes") ? selectAll(db, "lead_quotes", undefined, ownRows("lead_id")) : Promise.resolve([]),
      wanted.has("copilotContexts") ? selectOptional(db, "lead_copilot_context", undefined, ownRows("lead_id"), "lead_id") : Promise.resolve([]),
      wanted.has("copilotDismissals") ? selectOptional(db, "lead_copilot_dismissals", undefined, ownRows("lead_id")) : Promise.resolve([]),
      wanted.has("communicationDrafts")
        ? selectOptional(db, "lead_communication_drafts", "created_at", ownRows("lead_id"))
        : Promise.resolve([]),
      wanted.has("packages") ? loadLeadPackages(db) : Promise.resolve([]),
      wanted.has("sources") ? selectAll(db, "lead_sources", undefined) : Promise.resolve([]),
    ]);

  return {
    leads: leads as LeadRow[],
    activity: activity as LeadActivityRow[],
    notes: notes as LeadNoteRow[],
    quotes: quotes as LeadQuoteRow[],
    copilotContexts: copilotContexts as LeadCopilotContextRow[],
    copilotDismissals: copilotDismissals as LeadCopilotDismissalRow[],
    communicationDrafts: communicationDrafts as LeadCommunicationDraftRow[],
    packages,
    sources: (sources as LeadSourceRow[]).sort((a, b) => a.sort_order - b.sort_order),
  };
}

/** The four lead columns the dashboard's counts and attention items read. */
export type DashboardLeadFacts = Pick<LeadRow, "id" | "stage" | "assigned_to_id" | "last_contacted_at" | "created_at">;

/**
 * Narrow read for the dashboard, which only counts leads and flags unassigned
 * or uncontacted ones. `loadLeadStore` selects every column of every lead
 * (including notes-sized text fields) and the dashboard was paying for all of
 * it on every visit just to read these.
 */
export async function loadLeadDashboardFacts(db: Db): Promise<DashboardLeadFacts[]> {
  const { data, error } = await db
    .from("leads")
    .select("id, stage, assigned_to_id, last_contacted_at, created_at");
  if (error) throw new LeadPersistenceError("leads", "select", error);
  return (data ?? []) as DashboardLeadFacts[];
}

/** The columns the dashboard's quote counts read - no price, customer or pricing snapshot. */
export type QuoteDashboardFacts = Pick<LeadQuoteRow, "id" | "reference" | "status" | "valid_until" | "sent_at" | "created_at">;

/**
 * Narrow read for the dashboard's Quotes pending block and quote tiles.
 * `loadLeadStore({ only: ["quotes"] })` selects every column of every quote,
 * pricing snapshots included - the same cost `loadLeadDashboardFacts` was
 * added to avoid for leads. Same table, same RLS; fewer columns, no view.
 */
export async function loadQuoteDashboardFacts(db: Db): Promise<QuoteDashboardFacts[]> {
  const { data, error } = await db
    .from("lead_quotes")
    .select("id, reference, status, valid_until, sent_at, created_at");
  if (error) throw new LeadPersistenceError("lead_quotes", "select", error);
  return (data ?? []) as QuoteDashboardFacts[];
}

/** A point-in-time copy to diff against once the mutator has run. */
export function snapshotLeadStore(store: LeadStore): LeadStore {
  return structuredClone(store);
}

const TIMESTAMP = /^\d{4}-\d{2}-\d{2}T[\d:.]+(?:Z|[+-]\d{2}:?\d{2})$/;

function sameValue(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (a === null || a === undefined) return b === null || b === undefined;
  if (b === null || b === undefined) return false;
  if (typeof a === "string" && typeof b === "string") {
    if (TIMESTAMP.test(a) && TIMESTAMP.test(b)) return Date.parse(a) === Date.parse(b);
    return false;
  }
  if (typeof a === "number" || typeof b === "number") return Number(a) === Number(b);
  if (typeof a === "object" && typeof b === "object") {
    return JSON.stringify(a) === JSON.stringify(b);
  }
  return false;
}

function sameRow(a: Row, b: Row): boolean {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const key of keys) {
    if (!sameValue(a[key], b[key])) return false;
  }
  return true;
}

interface MutableCollectionSpec {
  key: keyof LeadStore;
  table: string;
  pk: string;
  /** History tables: inserted only, never updated or deleted by a diff. */
  appendOnly?: boolean;
}

/** Declaration order is write order — `leads` first so children can reference it. */
const MUTABLE_COLLECTIONS: MutableCollectionSpec[] = [
  { key: "leads", table: "leads", pk: "id" },
  { key: "activity", table: "lead_activity", pk: "id", appendOnly: true },
  { key: "notes", table: "lead_notes", pk: "id", appendOnly: true },
  { key: "quotes", table: "lead_quotes", pk: "id" },
  { key: "copilotContexts", table: "lead_copilot_context", pk: "lead_id" },
  { key: "copilotDismissals", table: "lead_copilot_dismissals", pk: "id", appendOnly: true },
  { key: "communicationDrafts", table: "lead_communication_drafts", pk: "id" },
];

/** PostgREST caps a single request; chunk anything that could exceed it. */
const CHUNK = 500;

function chunked<T>(rows: T[]): T[][] {
  if (rows.length <= CHUNK) return [rows];
  const out: T[][] = [];
  for (let i = 0; i < rows.length; i += CHUNK) out.push(rows.slice(i, i + CHUNK));
  return out;
}

/**
 * Writes the lead rows a mutation changed.
 *
 * A new lead is inserted. An existing one is PATCHED — only the columns the mutator changed — and only if it is still the version that was read
 * (`updated_at`, which the database bumps on every update). The previous whole-row upsert let a stale page silently put back every column a colleague
 * had just changed; now it fails with `LeadConflictError` instead, and nothing about that lead is written.
 */
/** Columns the database computes. Reading them with `select *` is fine; writing one back is an error. */
const GENERATED_LEAD_COLUMNS = ["email_normalised"] as const;

function withoutGeneratedColumns(row: Row): Row {
  const copy = { ...row };
  for (const column of GENERATED_LEAD_COLUMNS) delete copy[column];
  return copy;
}

/**
 * Patches only the changed columns of one quote, and only while its status is still the one that was read: a decision a colleague made in the
 * meantime (accepted, declined, cancelled) is reported as a conflict rather than overwritten.
 */
async function writeQuoteChange(db: Db, old: Row, next: Row): Promise<void> {
  const patch: Row = {};
  for (const key of new Set([...Object.keys(old), ...Object.keys(next)])) {
    if (!sameValue(old[key], next[key])) patch[key] = next[key] ?? null;
  }
  delete patch.id;
  if (Object.keys(patch).length === 0) return;

  let query = db.from("lead_quotes").update(patch).eq("id", next.id);
  if (old.status) query = query.eq("status", old.status);
  const { data, error } = await query.select("id");
  if (error) throw new LeadPersistenceError("lead_quotes", "update", error);
  if (!data || data.length === 0) throw new LeadConflictError(String(next.lead_id));
}

async function writeLeadRows(db: Db, previous: Map<string, Row>, pending: Row[]): Promise<void> {
  const inserts: Row[] = [];

  for (const row of pending) {
    const old = previous.get(String(row.id));
    if (!old) {
      inserts.push(row);
      continue;
    }

    const patch: Row = {};
    for (const key of new Set([...Object.keys(old), ...Object.keys(row)])) {
      if (!sameValue(old[key], row[key])) patch[key] = row[key] ?? null;
    }
    // The database stamps updated_at itself; it is the version this write is checked against, not a value to send.
    delete patch.updated_at;
    delete patch.id;
    for (const column of GENERATED_LEAD_COLUMNS) delete patch[column];
    if (Object.keys(patch).length === 0) continue;

    const { data, error } = await db.from("leads").update(patch).eq("id", row.id).eq("updated_at", old.updated_at).select("id");
    if (error) throw new LeadPersistenceError("leads", "update", error);
    if (!data || data.length === 0) throw new LeadConflictError(String(row.id));
  }

  if (inserts.length === 0) return;
  for (const batch of chunked(inserts.map(withoutGeneratedColumns))) {
    const { error } = await db.from("leads").insert(batch);
    if (error) throw new LeadPersistenceError("leads", "insert", error);
  }
}

/**
 * Writes everything the mutation changed, and nothing it did not.
 *
 * Rows are compared by primary key against the pre-mutation snapshot: absent
 * before means insert, present and different means update, present before and
 * gone after means delete.
 */
export async function persistLeadStore(
  db: Db,
  before: LeadStore,
  after: LeadStore,
): Promise<void> {
  for (const spec of MUTABLE_COLLECTIONS) {
    const previous = new Map(
      (before[spec.key] as Row[]).map((row) => [String(row[spec.pk]), row]),
    );

    const pending: Row[] = [];
    for (const row of after[spec.key] as Row[]) {
      const key = String(row[spec.pk]);
      const old = previous.get(key);
      if (spec.appendOnly && old) continue;
      if (old && sameRow(old, row)) continue;
      pending.push(row);
    }

    if (pending.length === 0) continue;

    if (spec.key === "leads") {
      await writeLeadRows(db, previous, pending);
      continue;
    }
    if (spec.key === "quotes") {
      const inserts = pending.filter((row) => !previous.has(String(row.id)));
      for (const row of pending) {
        const old = previous.get(String(row.id));
        if (old) await writeQuoteChange(db, old, row);
      }
      for (const batch of chunked(inserts)) {
        if (batch.length === 0) continue;
        const { error } = await db.from(spec.table).insert(batch);
        if (error) throw new LeadPersistenceError(spec.table, "insert", error);
      }
      continue;
    }

    for (const batch of chunked(pending)) {
      // History tables are INSERT-only for browser sessions (20270125090000_leads_rls_least_privilege.sql): an upsert is
      // `INSERT … ON CONFLICT DO UPDATE`, which needs UPDATE privilege even when nothing conflicts. A plain insert is also
      // the honest statement of intent — `pending` here only ever holds rows that did not exist before.
      const { error } = spec.appendOnly
        ? await db.from(spec.table).insert(batch)
        : await db.from(spec.table).upsert(batch, { onConflict: spec.pk });
      if (error) throw new LeadPersistenceError(spec.table, "insert", error);
    }
  }

  for (const spec of [...MUTABLE_COLLECTIONS].reverse()) {
    if (spec.appendOnly) continue;

    const surviving = new Set((after[spec.key] as Row[]).map((row) => String(row[spec.pk])));
    const removed = (before[spec.key] as Row[])
      .map((row) => String(row[spec.pk]))
      .filter((key) => !surviving.has(key));

    if (removed.length === 0) continue;

    for (const batch of chunked(removed)) {
      const { error } = await db.from(spec.table).delete().in(spec.pk, batch);
      if (error) throw new LeadPersistenceError(spec.table, "delete", error);
    }
  }
}

/** Another writer changed the lead between this action reading it and writing it. */
export class LeadConflictError extends Error {
  constructor(readonly leadId: string) {
    super("Someone else changed this lead just now.");
    this.name = "LeadConflictError";
  }
}

/**
 * Writes the change one mutator made to ONE lead: only the columns that changed (so a colleague's edit to another column survives), only if
 * the lead is still as it was read (compare-and-swap on `updated_at`, which the database bumps on every update), then the new history rows.
 * Meant for mutators that touch only the lead row and its history, such as follow-up, group selection and marking booked. Throws
 * `LeadConflictError` when the lead changed first; nothing is written then.
 */
export async function persistSingleLeadChange(db: Db, before: LeadStore, after: LeadStore, leadId: string): Promise<void> {
  const previous = before.leads.find((lead) => lead.id === leadId);
  const next = after.leads.find((lead) => lead.id === leadId);
  if (!previous || !next) throw new LeadPersistenceError("leads", "update", new Error("The lead is not in the store."));

  const patch: Row = {};
  for (const key of new Set([...Object.keys(previous), ...Object.keys(next)])) {
    const was = (previous as Row)[key];
    const now = (next as Row)[key];
    if (!sameValue(was, now)) patch[key] = now ?? null;
  }
  // The database stamps updated_at itself; it is the version this write is checked against, not a value to send.
  delete patch.updated_at;
  for (const column of GENERATED_LEAD_COLUMNS) delete patch[column];

  if (Object.keys(patch).length > 0) {
    const { data, error } = await db.from("leads").update(patch).eq("id", leadId).eq("updated_at", previous.updated_at).select("id");
    if (error) throw new LeadPersistenceError("leads", "update", error);
    if (!data || data.length === 0) throw new LeadConflictError(leadId);
  }

  // Notes and quotes of this lead, written after the lead itself so a version conflict leaves nothing behind.
  const knownNotes = new Set(before.notes.map((row) => row.id));
  const newNotes = after.notes.filter((row) => row.lead_id === leadId && !knownNotes.has(row.id));
  for (const batch of chunked(newNotes as Row[])) {
    if (batch.length === 0) continue;
    const { error } = await db.from("lead_notes").insert(batch);
    if (error) throw new LeadPersistenceError("lead_notes", "insert", error);
  }

  const previousQuotes = new Map(before.quotes.map((row) => [row.id, row as Row]));
  for (const quote of after.quotes as Row[]) {
    if (quote.lead_id !== leadId) continue;
    const old = previousQuotes.get(quote.id);
    if (!old) {
      const { error } = await db.from("lead_quotes").insert(quote);
      if (error) throw new LeadPersistenceError("lead_quotes", "insert", error);
      continue;
    }
    await writeQuoteChange(db, old, quote);
  }

  const knownActivity = new Set(before.activity.map((row) => row.id));
  const newActivity = after.activity.filter((row) => !knownActivity.has(row.id));
  for (const batch of chunked(newActivity as Row[])) {
    if (batch.length === 0) continue;
    const { error } = await db.from("lead_activity").insert(batch);
    if (error) throw new LeadPersistenceError("lead_activity", "insert", error);
  }
}

/**
 * Reads one lead, lets `mutate` change it, and writes that change safely. If a colleague changed the lead in between, the lead is read again and
 * `mutate` runs again on the fresh copy (a few times) instead of overwriting their change; a mutator that refuses (`ok: false`) writes nothing.
 * `collections` adds non-per-lead data the mutator needs (for example `packages`).
 */
export async function changeOneLead<T extends { ok: boolean }>(
  db: Db,
  leadId: string,
  mutate: (store: LeadStore) => T,
  options: { collections?: readonly (keyof LeadStore)[]; attempts?: number } = {},
): Promise<T | { ok: false; error: string }> {
  const attempts = options.attempts ?? 3;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    const store = await loadLeadStore(db, { only: ["leads", ...(options.collections ?? [])], leadId });
    const before = snapshotLeadStore(store);
    const outcome = mutate(store);
    if (!outcome.ok) return outcome;
    try {
      await persistSingleLeadChange(db, before, store, leadId);
      return outcome;
    } catch (cause) {
      if (!(cause instanceof LeadConflictError)) throw cause;
    }
  }
  return { ok: false, error: "Someone else changed this lead just now. Refresh and try again." };
}
