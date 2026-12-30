"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "zod";

import { requireUser } from "@/lib/dal";
import { canRoleViewPackage, capabilitiesForPackages } from "@/lib/access/packages-access";
import { loadDynamicCapabilities } from "@/lib/access/dynamic-capabilities";
import { getCurrentStaffRole } from "@/lib/data/departure-groups/departure-groups";
import { createClient } from "@/lib/supabase/server";
import { PACKAGE_WIZARD_STEP_TITLES } from "@/lib/types/packages";
import { PACKAGE_LIMITS } from "@/lib/validations/packages";

import { changesToContent, computePackageChanges } from "@/lib/packages/change-diff";
import type { PackageDeleteImpact } from "@/lib/packages/delete-impact";

import { formDataToDraftRow, rowToFormData } from "./create-package/mappers";
import { describePackageWriteFailure } from "./package-write-errors";
import { crossFieldIssues, isStepValid, publishProblems } from "./create-package/schemas";
import { packageFormSchema, toPackageFormData } from "./create-package/server-schema";
import type { PackageFormData } from "./create-package/types";

/**
 * Mutations for package templates.
 *
 * Server Actions are public POST endpoints, so each one re-authenticates with
 * `requireUser()`, re-checks the acting role's capability
 * (`lib/access/packages-access.ts`), and re-validates its payload rather than
 * trusting that the UI gated the call.
 */

export type SavePackageResult =
  /** Saved: a draft, or a live package whose changes were display-only or nothing. */
  | { ok: true; kind: "SAVED"; packageId: string; savedAt: string }
  /** A live package's payment/contract/booking changes were applied at once (approval is switched off for them) and recorded. */
  | { ok: true; kind: "APPLIED"; packageId: string; savedAt: string; appliedColumns: string[] }
  /** Display-only changes were saved; the rest waits for an administrator's approval. */
  | { ok: true; kind: "PENDING"; packageId: string; savedAt: string; requestId: string; appliedColumns: string[]; pendingColumns: string[] }
  | { ok: false; error: string; step?: number; field?: string; code?: "STALE" | "PENDING_EXISTS" };

export type PublishResult =
  | { ok: true; packageId: string }
  | { ok: false; error: string; step?: number; field?: string; code?: "STALE" };

export type PackageActionResult =
  | { ok: true; packageId: string }
  | { ok: false; error: string; code?: "STALE" };

/**
 * `archivePackageAction`'s own result — `LIVE_GROUPS` is not a failure the
 * caller should just show as an error toast: it carries `liveGroupCount` so
 * the UI can offer the force-archive-with-a-reason path instead
 * (ADMIN-only; see `archive_package()` in
 * supabase/migrations/20261006090000_packages_lifecycle_phase1.sql).
 */
export type ArchivePackageResult =
  | { ok: true; packageId: string }
  | { ok: false; error: string; code?: "STALE" }
  | { ok: false; error: string; code: "LIVE_GROUPS"; liveGroupCount: number };

/**
 * Every lifecycle mutation below goes through one of the five SECURITY
 * DEFINER RPCs in that same migration — `packages.status` no longer changes
 * via a plain `.update()` anywhere in this file. The RPCs are the actual
 * enforcement of which FROM/TO transitions are legal (see finding B2); this
 * helper only translates a Postgres error raised there into the same
 * `{ ok: false, code, error }` shape every other write in this module uses.
 * `40001` is this codebase's established convention for "someone else wrote
 * first, retry" (see `concurrencyConflictMessage()` in
 * lib/data/departure-groups/departure-groups-repository.ts) — every other error the RPCs
 * raise already carries a complete, friendly `message`.
 */
function mapLifecycleRpcError(error: { code?: string; message: string }): {
  code?: "STALE";
  error: string;
} {
  if (error.code === "40001") {
    return {
      code: "STALE",
      error: error.message || "This package changed elsewhere. Reload and try again.",
    };
  }
  return { error: describePackageWriteFailure(error).error };
}

const idSchema = z.uuid();

type PackageRateLimitedAction = "create_draft" | "duplicate" | "publish" | "code_lookup";

/**
 * Counts one use of a busy action against the caller's hour (consume_package_rate_limit, supabase/migrations/20270120090800_packages_abuse_limits.sql).
 * Returns the message to show when the limit is reached, or null to carry on. If the check itself cannot run the action is refused: a limit that
 * silently switches off when the database is slow is not a limit.
 */
async function packageRateLimitRefusal(
  supabase: ReturnType<typeof createClient>,
  action: PackageRateLimitedAction,
): Promise<string | null> {
  const { error } = await supabase.rpc("consume_package_rate_limit", { p_action: action });
  if (!error) return null;
  if (error.code === "P0001" && error.message) return describePackageWriteFailure(error).error;
  console.error(`[packages] rate limit check failed (${action}): ${error.message}`);
  return "Could not check how often this was used. Please try again.";
}

const savePackageInput = z.object({
  packageId: idSchema.nullable().optional(),
  form: packageFormSchema,
  /** The `updated_at` the client last saw. Required for an existing package: a stale write is refused rather than silently clobbered. */
  expectedUpdatedAt: z.string().max(64).optional(),
  /** Why a payment/contract/booking change is being made. Required by the database when the change touches them. */
  reason: z.string().trim().max(500).optional(),
  /** Replace the change already waiting for approval for this package. */
  supersedePending: z.boolean().optional(),
});

const archiveOptionsSchema = z.object({
  reason: z.string().trim().max(500).optional(),
  force: z.boolean().optional(),
});

const publishInput = z.object({
  packageId: idSchema.nullable().optional(),
  form: packageFormSchema,
  /** The `updated_at` the client last saw — see the compare-and-swap write below. */
  expectedUpdatedAt: z.string().max(64).optional(),
});

/** Says which field made the payload unreadable, so the person can fix it instead of guessing. */
function unreadablePayload(error: z.ZodError): { ok: false; error: string; field?: string } {
  const issue = error.issues[0];
  const field = issue?.path.filter((part) => part !== "form").join(".");
  if (!issue || !field) return { ok: false, error: "That package data could not be read." };
  return { ok: false, field, error: `That package data could not be read. ${field}: ${issue.message}` };
}

/** The first thing stopping `form` from being on sale: an incomplete step, then the rules that compare two steps (finding B6). */
function publishBlocker(form: PackageFormData): { step?: number; reason: string } | null {
  for (let step = 1; step <= 6; step++) {
    if (!isStepValid(step, form)) {
      return { step, reason: `step ${step} (${PACKAGE_WIZARD_STEP_TITLES[step - 1]}) is incomplete.` };
    }
  }
  const crossIssue = crossFieldIssues(form)[0];
  return crossIssue ? { reason: crossIssue } : null;
}

/** Every mutation refreshes the list and the package's own page; without an id (a change request) every package page. */
function revalidatePackage(packageId?: string) {
  revalidatePath("/packages");
  if (packageId) revalidatePath(`/packages/${packageId}`);
  else revalidatePath("/packages/[packageId]", "page");
}

/** For changes to what is on sale: the Departure Groups template picker and the Leads quoting catalogue read it too (finding F3). */
function revalidatePackageAndCatalogue(packageId?: string) {
  revalidatePackage(packageId);
  revalidatePath("/departure-groups");
  revalidatePath("/leads");
}

/**
 * `can` merges a custom role's saved overrides (Management → Roles &
 * Permissions, `role_permissions` for the "packages" module) over the
 * built-in default for the caller's base role — not the hardcoded default
 * alone. Before this, `capabilitiesForPackages(role)` was called directly
 * everywhere in this module, so anything an ADMIN configured for a custom
 * role in the Roles & Permissions editor had no effect at all on Packages:
 * every custom role was silently stuck with its base role's hardcoded
 * capabilities (finding A4 in docs/modules/packages-production-readiness-plan.md).
 */
async function requirePackageCapability<K extends string>(
  key: K,
  check: (can: ReturnType<typeof capabilitiesForPackages>) => boolean,
) {
  const user = await requireUser();
  const { role, roleId, agencyId } = await getCurrentStaffRole();
  const supabase = createClient(await cookies());
  const can = await loadDynamicCapabilities(
    supabase,
    roleId,
    "packages",
    capabilitiesForPackages(role),
  );
  if (!check(can)) {
    return { ok: false as const, error: "You do not have permission to do that." };
  }
  return { ok: true as const, user, role, agencyId, can };
}

/**
 * Object-level check to run alongside the module-level capability gate
 * above. `requirePackageCapability()` only answers "can this role touch
 * packages at all" — it says nothing about *this* package, so on its own it
 * let MARKETING (whose real rule is "own drafts or Open for Sale", enforced
 * by `canRoleViewPackage`) publish, unpublish, feature, archive, restore or
 * duplicate *any* package, including another user's draft, because most
 * mutations never fetched the row to check. See
 * docs/modules/packages-production-readiness-plan.md, finding A5.
 *
 * Fetches a narrow projection and runs `canRoleViewPackage`. Callers that
 * already select the full row for their own purposes (publish-existing,
 * duplicate, get-for-edit) should run `canRoleViewPackage` inline against
 * that row instead of calling this a second time.
 */
async function requirePackageRow(
  packageId: string,
  gate: { role: Awaited<ReturnType<typeof getCurrentStaffRole>>["role"]; user: { id: string } },
  supabase: ReturnType<typeof createClient>,
): Promise<
  | {
      ok: true;
      row: { id: string; status: string; owner_id: string | null; updated_at: string; internal_code: string | null };
    }
  | { ok: false; error: string }
> {
  // `updated_at` is fetched here too so every lifecycle action can pass it
  // straight to its RPC as `p_expected_updated_at` — this read and that
  // write happen within the same request, so it is always the freshest
  // value the server has seen, giving every list-menu lifecycle action
  // optimistic-concurrency protection for free, with no client cooperation
  // required (unlike the wizard's publish, which genuinely needs the
  // client's own last-seen value — see `publishPackageAction`).
  const { data: row, error } = await supabase
    .from("packages")
    .select("id, status, owner_id, updated_at, internal_code")
    .eq("id", packageId)
    .maybeSingle();

  if (error) return { ok: false, error: describePackageWriteFailure(error).error };
  if (!row) return { ok: false, error: "That package no longer exists." };
  if (!canRoleViewPackage(row.status, gate.role, row.owner_id, gate.user.id)) {
    return { ok: false, error: "You do not have permission to do that." };
  }
  return { ok: true, row };
}

/**
 * Saves a package. Nothing in the wizard saves on its own: this runs only when the person presses Save draft or Save changes (TASK-043).
 *
 * - No `packageId`: creates a Draft owned by the caller.
 * - A Draft: writes only the columns that changed, refusing a stale write.
 * - Open for Sale / Sales Closed: display-only changes save at once; payment, contract and booking changes go through `submit_package_change`
 *   (reason required, then approval or immediate recorded application, depending on the agency's switches). The database recomputes the difference and
 *   enforces all of it; this action only decides what to send.
 * - Archived: refused.
 *
 * Tolerant on purpose for drafts: an incomplete package is a legitimate draft. It never changes `status` or `featured`.
 */
export async function savePackageAction(input: unknown): Promise<SavePackageResult> {
  const gate = await requirePackageCapability("savePackage", (can) => can.createPackage || can.editPackage);
  if (!gate.ok) return { ok: false, error: gate.error };

  const parsed = savePackageInput.safeParse(input);
  if (!parsed.success) return unreadablePayload(parsed.error);

  const form = toPackageFormData(parsed.data.form);
  const supabase = createClient(await cookies());

  if (!parsed.data.packageId) {
    if (!gate.can.createPackage) return { ok: false, error: "You do not have permission to do that." };
    const createRefusal = await packageRateLimitRefusal(supabase, "create_draft");
    if (createRefusal) return { ok: false, error: createRefusal };

    const { data, error } = await supabase
      .from("packages")
      .insert({ ...formDataToDraftRow(form), status: "Draft", featured: false, owner_id: gate.user.id })
      .select("id, updated_at")
      .single();

    if (error) {
      return { ok: false, ...describePackageWriteFailure(error, { internalCode: form.internalCode }) };
    }
    revalidatePackage(data.id);
    return { ok: true, kind: "SAVED", packageId: data.id, savedAt: data.updated_at };
  }

  if (!gate.can.editPackage) return { ok: false, error: "You do not have permission to do that." };
  if (!parsed.data.expectedUpdatedAt) {
    return { ok: false, code: "STALE", error: "This package changed elsewhere. Reload and try again." };
  }

  const { data: current, error: readError } = await supabase
    .from("packages")
    .select("*")
    .eq("id", parsed.data.packageId)
    .maybeSingle();
  if (readError) return { ok: false, error: describePackageWriteFailure(readError).error };
  if (!current) return { ok: false, error: "That package no longer exists." };
  if (!canRoleViewPackage(current.status, gate.role, current.owner_id, gate.user.id)) {
    return { ok: false, error: "You do not have permission to do that." };
  }
  if (current.status === "Archived") {
    return { ok: false, error: "An archived package cannot be edited. Restore it first." };
  }
  if (current.updated_at !== parsed.data.expectedUpdatedAt) {
    return { ok: false, code: "STALE", error: "This package changed elsewhere. Reload and try again." };
  }

  const savedForm = rowToFormData(current);
  const changes = computePackageChanges(savedForm, form);
  if (changes.length === 0) {
    return { ok: true, kind: "SAVED", packageId: current.id, savedAt: current.updated_at };
  }
  const content = changesToContent(changes);

  if (current.status === "Draft") {
    const { data, error } = await supabase
      .from("packages")
      .update(content)
      .eq("id", current.id)
      .eq("updated_at", current.updated_at)
      .select("id, updated_at")
      .maybeSingle();

    if (error) {
      return { ok: false, ...describePackageWriteFailure(error, { internalCode: form.internalCode }) };
    }
    if (!data) {
      return { ok: false, code: "STALE", error: "This package changed elsewhere. Reload and try again." };
    }
    revalidatePackage(data.id);
    return { ok: true, kind: "SAVED", packageId: data.id, savedAt: data.updated_at };
  }

  // On sale, so the publish rules still apply. Only problems this edit introduces are refused: a package published before a rule existed must stay
  // editable, or nobody could correct it one part at a time.
  // Problems are counted per step and message: a second milestone with the same fault as an old one is still a new problem.
  const tolerated = new Map<string, number>();
  const problemKey = (problem: { step?: number; message: string }) => `${problem.step ?? ""}:${problem.message}`;
  for (const problem of publishProblems(savedForm)) {
    tolerated.set(problemKey(problem), (tolerated.get(problemKey(problem)) ?? 0) + 1);
  }
  const newProblem = publishProblems(form).find((problem) => {
    const left = tolerated.get(problemKey(problem)) ?? 0;
    tolerated.set(problemKey(problem), left - 1);
    return left <= 0;
  });
  if (newProblem) {
    return { ok: false, step: newProblem.step, error: `This package is on sale, so it must stay complete. ${newProblem.message}` };
  }

  // On sale: the database function sorts the changes into tiers, enforces the capability, the reason and the approval switches.
  const { data: result, error: rpcError } = await supabase.rpc("submit_package_change", {
    p_package_id: current.id,
    p_content: content,
    p_expected_updated_at: current.updated_at,
    p_reason: parsed.data.reason ?? null,
    p_supersede: parsed.data.supersedePending === true,
  });

  if (rpcError) {
    if (rpcError.code === "23505") {
      return { ok: false, ...describePackageWriteFailure(rpcError, { internalCode: form.internalCode }) };
    }
    if (/already waiting for approval/i.test(rpcError.message)) {
      return { ok: false, code: "PENDING_EXISTS", error: "Another change is already waiting for approval for this package." };
    }
    return { ok: false, ...mapLifecycleRpcError(rpcError) };
  }

  const outcome = result as {
    status?: string;
    request_id?: string | null;
    applied_columns?: string[];
    pending_columns?: string[];
  } | null;

  const { data: fresh } = await supabase.from("packages").select("updated_at").eq("id", current.id).maybeSingle();
  const savedAt = fresh?.updated_at ?? current.updated_at;

  revalidatePackageAndCatalogue(current.id);

  const appliedColumns = outcome?.applied_columns ?? [];
  const pendingColumns = outcome?.pending_columns ?? [];
  if (outcome?.status === "PENDING" && outcome.request_id) {
    return { ok: true, kind: "PENDING", packageId: current.id, savedAt, requestId: outcome.request_id, appliedColumns, pendingColumns };
  }
  if (outcome?.status === "APPLIED") {
    return { ok: true, kind: "APPLIED", packageId: current.id, savedAt, appliedColumns };
  }
  return { ok: true, kind: "SAVED", packageId: current.id, savedAt };
}

/**
 * Publishes a package. Unlike the draft path this re-runs every step's
 * validation server-side, so a caller cannot POST an incomplete package
 * straight to "Open for Sale".
 */
export async function publishPackageAction(
  input: unknown,
): Promise<PublishResult> {
  const gate = await requirePackageCapability("publishPackage", (can) => can.publishPackage);
  if (!gate.ok) return { ok: false, error: gate.error };

  const parsed = publishInput.safeParse(input);
  if (!parsed.success) return unreadablePayload(parsed.error);

  const form = toPackageFormData(parsed.data.form);

  const blocker = publishBlocker(form);
  if (blocker) {
    return { ok: false, step: blocker.step, error: blocker.step ? `S${blocker.reason.slice(1)}` : blocker.reason };
  }
  if (parsed.data.packageId && !parsed.data.expectedUpdatedAt) {
    return { ok: false, code: "STALE", error: "This package changed elsewhere. Reload and try again." };
  }

  const supabase = createClient(await cookies());

  if (parsed.data.packageId) {
    const access = await requirePackageRow(parsed.data.packageId, gate, supabase);
    if (!access.ok) return { ok: false, error: access.error };
  }

  // After the form checks above, so a form that is refused for being incomplete does not use up an attempt.
  const publishRefusal = await packageRateLimitRefusal(supabase, "publish");
  if (publishRefusal) return { ok: false, error: publishRefusal };

  // The whole publish — role and agency check, row lock, stale-write compare,
  // the content write, the Draft/Sales Closed -> Open for Sale transition, the
  // activity-log entry and the version — happens in one database transaction
  // (`publish_package_with_content`, TASK-043 PKG-01/PKG-05). The database,
  // not this action, decides which transition is legal from the row's REAL
  // status, so a stale or forged `form.status` cannot matter. Only the
  // draft-safe columns are sent: `status`, `featured` and every lifecycle
  // column are never part of the content, so a publish cannot set `featured`.
  const { data, error } = await supabase.rpc("publish_package_with_content", {
    p_package_id: parsed.data.packageId ?? null,
    p_content: formDataToDraftRow(form),
    p_expected_updated_at: parsed.data.expectedUpdatedAt ?? null,
  });

  if (error) {
    if (error.code === "23505") {
      return {
        ok: false,
        ...describePackageWriteFailure(error, { internalCode: form.internalCode }),
      };
    }
    return { ok: false, ...mapLifecycleRpcError(error) };
  }

  const publishedId = (data as { id: string } | null)?.id;
  if (!publishedId) {
    return { ok: false, error: "This package could not be published. Please try again." };
  }

  revalidatePackageAndCatalogue(publishedId);
  return { ok: true, packageId: publishedId };
}

/** Publish for an already-saved package straight from the list — used by the row menu. */
export async function publishExistingPackageAction(
  packageId: string,
): Promise<PackageActionResult> {
  const gate = await requirePackageCapability("publishPackage", (can) => can.publishPackage);
  if (!gate.ok) return gate;

  const parsedId = idSchema.safeParse(packageId);
  if (!parsedId.success) return { ok: false, error: "Invalid package reference." };

  const supabase = createClient(await cookies());
  const { data: row, error: readError } = await supabase
    .from("packages")
    .select("*")
    .eq("id", parsedId.data)
    .maybeSingle();
  if (readError) return { ok: false, error: describePackageWriteFailure(readError).error };
  if (!row) return { ok: false, error: "That package no longer exists." };
  if (!canRoleViewPackage(row.status, gate.role, row.owner_id, gate.user.id)) {
    return { ok: false, error: "You do not have permission to do that." };
  }

  const blocker = publishBlocker(rowToFormData(row));
  if (blocker) return { ok: false, error: `Cannot publish — ${blocker.reason}` };
  const publishExistingRefusal = await packageRateLimitRefusal(supabase, "publish");
  if (publishExistingRefusal) return { ok: false, error: publishExistingRefusal };

  // The freshly-read `row.updated_at` above doubles as the optimistic-
  // concurrency guard — this read and this write are the same request, so
  // it is always the newest value the server has seen.
  const { error } = await supabase.rpc("publish_package", {
    p_package_id: parsedId.data,
    p_expected_updated_at: row.updated_at,
  });
  if (error) return { ok: false, ...mapLifecycleRpcError(error) };

  // The version is recorded inside publish_package, in the same transaction.

  revalidatePackageAndCatalogue(parsedId.data);
  return { ok: true, packageId: parsedId.data };
}

const checkCodeInput = z.object({
  code: z.string().trim().min(1).max(PACKAGE_LIMITS.code),
  /** The package being edited, so its own saved code is not reported as taken. */
  packageId: idSchema.nullable().optional(),
});

export type PackageCodeCheckResult =
  | { ok: true; available: true }
  | { ok: true; available: false; suggestion: string }
  | { ok: false; error: string };

/**
 * Tells the wizard's Package Code field whether a code is free in the caller's
 * agency, and if not, the next free `CODE-2`, `CODE-3`, ... It mirrors the
 * `packages_internal_code_agency_unique` index (case-insensitive, per agency),
 * but the index remains the authority: this is only an early, friendly warning,
 * and the save/publish actions still translate a race into the same message.
 */
export async function checkPackageCodeAction(input: unknown): Promise<PackageCodeCheckResult> {
  const gate = await requirePackageCapability(
    "createPackage",
    (can) => can.createPackage || can.editPackage,
  );
  if (!gate.ok) return { ok: false, error: gate.error };

  const parsed = checkCodeInput.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Enter a package code first." };

  const { code, packageId } = parsed.data;
  const escapeLike = (value: string) => value.replace(/[\\%_]/g, (character) => `\\${character}`);

  // Row-level security already scopes this to the caller's agency.
  const supabase = createClient(await cookies());
  const lookupRefusal = await packageRateLimitRefusal(supabase, "code_lookup");
  if (lookupRefusal) return { ok: false, error: lookupRefusal };
  const takenBy = (rows: { id: string; internal_code: string }[] | null) =>
    new Set((rows ?? []).filter((row) => row.id !== packageId).map((row) => row.internal_code.trim().toLowerCase()));

  // The exact code first: a prefix search alone can fill its page with longer codes and miss the one asked about.
  const exact = await supabase.from("packages").select("id, internal_code").ilike("internal_code", escapeLike(code)).limit(10);
  if (exact.error) return { ok: false, error: describePackageWriteFailure(exact.error).error };
  if (!takenBy(exact.data).has(code.toLowerCase())) return { ok: true, available: true };

  // Leave room for the suffix, so a suggestion is never longer than a code may be.
  const base = code.slice(0, PACKAGE_LIMITS.code - 4);
  const suffixed = await supabase
    .from("packages")
    .select("id, internal_code")
    .ilike("internal_code", `${escapeLike(base)}-%`)
    .order("internal_code", { ascending: false })
    .limit(1000);
  if (suffixed.error) return { ok: false, error: describePackageWriteFailure(suffixed.error).error };

  const taken = takenBy(suffixed.data);
  for (let suffix = 2; suffix <= 200; suffix++) {
    const candidate = `${base}-${suffix}`;
    if (!taken.has(candidate.toLowerCase())) {
      return { ok: true, available: false, suggestion: candidate };
    }
  }
  return { ok: true, available: false, suggestion: `${code.slice(0, PACKAGE_LIMITS.code - 10)}-${Date.now().toString(36).toUpperCase()}` };
}

export type NextPackageCodeResult =
  | { ok: true; code: string }
  | { ok: false; error: string };

/**
 * Picks the next unused `PKG-<year>-NNNN` code in the caller's agency for the
 * wizard's read-only Package Code field. Like `checkPackageCodeAction`, it is an
 * early answer only: the unique index stays the authority if two people race.
 */
export async function getNextPackageCodeAction(): Promise<NextPackageCodeResult> {
  const gate = await requirePackageCapability(
    "createPackage",
    (can) => can.createPackage || can.editPackage,
  );
  if (!gate.ok) return { ok: false, error: gate.error };

  const prefix = `PKG-${new Date().getFullYear()}-`;
  const supabase = createClient(await cookies());
  const nextCodeRefusal = await packageRateLimitRefusal(supabase, "code_lookup");
  if (nextCodeRefusal) return { ok: false, error: nextCodeRefusal };
  const { data, error } = await supabase
    .from("packages")
    .select("internal_code")
    .ilike("internal_code", `${prefix}%`)
    // Highest first: the server returns at most 1000 rows (`max_rows`), and only the top of the sequence matters.
    .order("internal_code", { ascending: false })
    .limit(1000);
  if (error) return { ok: false, error: describePackageWriteFailure(error).error };

  const taken = new Set((data ?? []).map((row) => row.internal_code.trim().toLowerCase()));
  let highestNumber = 0;
  for (const usedCode of taken) {
    const match = /^pkg-\d{4}-(\d+)$/.exec(usedCode);
    if (match) highestNumber = Math.max(highestNumber, Number(match[1]));
  }

  let nextNumber = highestNumber + 1;
  let candidate = `${prefix}${String(nextNumber).padStart(4, "0")}`;
  while (taken.has(candidate.toLowerCase())) {
    nextNumber += 1;
    candidate = `${prefix}${String(nextNumber).padStart(4, "0")}`;
  }
  return { ok: true, code: candidate };
}

/** Open for Sale -> Sales Closed. */
export async function unpublishPackageAction(
  packageId: string,
): Promise<PackageActionResult> {
  const gate = await requirePackageCapability("publishPackage", (can) => can.publishPackage);
  if (!gate.ok) return gate;

  const parsedId = idSchema.safeParse(packageId);
  if (!parsedId.success) return { ok: false, error: "Invalid package reference." };

  const supabase = createClient(await cookies());
  const access = await requirePackageRow(parsedId.data, gate, supabase);
  if (!access.ok) return { ok: false, error: access.error };

  const { error } = await supabase.rpc("close_package_sales", {
    p_package_id: parsedId.data,
    p_expected_updated_at: access.row.updated_at,
  });
  if (error) return { ok: false, ...mapLifecycleRpcError(error) };

  revalidatePackageAndCatalogue(parsedId.data);
  return { ok: true, packageId: parsedId.data };
}

/**
 * Sales Closed -> Open for Sale. Previously there was no way back to Open
 * for Sale once a package's sales were closed (finding E5) — this is the
 * missing return path.
 */
export async function reopenPackageAction(
  packageId: string,
): Promise<PackageActionResult> {
  const gate = await requirePackageCapability("publishPackage", (can) => can.publishPackage);
  if (!gate.ok) return gate;

  const parsedId = idSchema.safeParse(packageId);
  if (!parsedId.success) return { ok: false, error: "Invalid package reference." };

  const supabase = createClient(await cookies());
  // A full-row read, not `requirePackageRow()` — a Sales Closed package can
  // still be edited (ADMIN/OPERATIONS keep `editPackage` regardless of
  // status), so its content needs the same re-validation `publish_package`
  // gets before it is legal to reopen for sale again.
  const { data: row, error: readError } = await supabase
    .from("packages")
    .select("*")
    .eq("id", parsedId.data)
    .maybeSingle();
  if (readError) return { ok: false, error: describePackageWriteFailure(readError).error };
  if (!row) return { ok: false, error: "That package no longer exists." };
  if (!canRoleViewPackage(row.status, gate.role, row.owner_id, gate.user.id)) {
    return { ok: false, error: "You do not have permission to do that." };
  }

  const blocker = publishBlocker(rowToFormData(row));
  if (blocker) return { ok: false, error: `Cannot reopen — ${blocker.reason}` };

  const { error } = await supabase.rpc("reopen_package", {
    p_package_id: parsedId.data,
    p_expected_updated_at: row.updated_at,
  });
  if (error) return { ok: false, ...mapLifecycleRpcError(error) };

  revalidatePackageAndCatalogue(parsedId.data);
  return { ok: true, packageId: parsedId.data };
}

export async function setPackageFeaturedAction(
  packageId: string,
  featured: boolean,
): Promise<PackageActionResult> {
  const gate = await requirePackageCapability("toggleFeatured", (can) => can.toggleFeatured);
  if (!gate.ok) return gate;

  const parsedId = idSchema.safeParse(packageId);
  if (!parsedId.success) return { ok: false, error: "Invalid package reference." };
  if (typeof featured !== "boolean") return { ok: false, error: "Choose featured or not featured." };

  const supabase = createClient(await cookies());
  const access = await requirePackageRow(parsedId.data, gate, supabase);
  if (!access.ok) return { ok: false, error: access.error };

  const { data, error } = await supabase
    .from("packages")
    .update({ featured })
    .eq("id", parsedId.data)
    .select("id")
    .maybeSingle();

  if (error) return { ok: false, error: describePackageWriteFailure(error).error };
  if (!data) return { ok: false, error: "That package no longer exists." };

  revalidatePackage(data.id);
  return { ok: true, packageId: data.id };
}

/**
 * Archives a package. Unlike delete, this is always reversible — the row
 * stays, `archived_at` is stamped, and it drops out of the default list
 * views into the Archived view.
 *
 * Refused when the package still has live departure groups, unless
 * `options.force` — which additionally requires ADMIN and a non-empty
 * `options.reason` — because archiving used to silently pull a package out
 * from under groups that were still actively selling off it, with no
 * warning at all (finding B3). The live-group count is checked here first,
 * before ever calling the RPC, so the UI can react to `code: "LIVE_GROUPS"`
 * by offering the force-archive-with-a-reason flow instead of a plain error
 * toast; `archive_package()` re-checks the same guard itself as the
 * authoritative backstop against a group being created in the gap between
 * this check and the write.
 */
export async function archivePackageAction(
  packageId: string,
  options?: { reason?: string; force?: boolean },
): Promise<ArchivePackageResult> {
  const gate = await requirePackageCapability(
    "archiveOrRestorePackage",
    (can) => can.archiveOrRestorePackage,
  );
  if (!gate.ok) return gate;

  const parsedId = idSchema.safeParse(packageId);
  if (!parsedId.success) return { ok: false, error: "Invalid package reference." };
  const parsedOptions = archiveOptionsSchema.safeParse(options ?? {});
  if (!parsedOptions.success) return { ok: false, error: "The archive reason could not be read." };
  options = parsedOptions.data;

  const supabase = createClient(await cookies());
  const access = await requirePackageRow(parsedId.data, gate, supabase);
  if (!access.ok) return { ok: false, error: access.error };

  const { data: usage, error: usageError } = await supabase
    .from("package_usage")
    .select("live_group_count")
    .eq("package_id", parsedId.data)
    .maybeSingle();
  if (usageError) return { ok: false, error: describePackageWriteFailure(usageError).error };
  const liveGroupCount = usage?.live_group_count ?? 0;

  if (liveGroupCount > 0 && !options?.force) {
    return {
      ok: false,
      code: "LIVE_GROUPS",
      liveGroupCount,
      error: `This package has ${liveGroupCount} live departure group${
        liveGroupCount === 1 ? "" : "s"
      }. Close sales instead, or force-archive with a reason.`,
    };
  }
  if (liveGroupCount > 0 && options?.force) {
    if (gate.role !== "ADMIN") {
      return {
        ok: false,
        error: "Only an administrator can archive a package that still has live departure groups.",
      };
    }
    if (!options.reason || !options.reason.trim()) {
      return {
        ok: false,
        error: "A reason is required to archive a package that still has live departure groups.",
      };
    }
  }

  const { error } = await supabase.rpc("archive_package", {
    p_package_id: parsedId.data,
    p_expected_updated_at: access.row.updated_at,
    p_reason: options?.reason?.trim() || null,
    p_force: !!options?.force,
  });
  if (error) return { ok: false, ...mapLifecycleRpcError(error) };

  revalidatePackageAndCatalogue(parsedId.data);
  return { ok: true, packageId: parsedId.data };
}

/**
 * Archived -> whatever status the package held immediately before it was
 * archived, via `previous_status` (falls back to Draft only when that is
 * unknown). Previously this always forced Draft regardless of what had
 * actually been archived — an Open for Sale package restored as a Draft
 * silently lost its sellable status (finding B2).
 */
export async function restorePackageAction(
  packageId: string,
): Promise<PackageActionResult> {
  const gate = await requirePackageCapability(
    "archiveOrRestorePackage",
    (can) => can.archiveOrRestorePackage,
  );
  if (!gate.ok) return gate;

  const parsedId = idSchema.safeParse(packageId);
  if (!parsedId.success) return { ok: false, error: "Invalid package reference." };

  const supabase = createClient(await cookies());
  const access = await requirePackageRow(parsedId.data, gate, supabase);
  if (!access.ok) return { ok: false, error: access.error };

  const { error } = await supabase.rpc("restore_package", {
    p_package_id: parsedId.data,
    p_expected_updated_at: access.row.updated_at,
  });
  if (error) return { ok: false, ...mapLifecycleRpcError(error) };

  revalidatePackageAndCatalogue(parsedId.data);
  return { ok: true, packageId: parsedId.data };
}

/** Columns a copy must not inherit: identity, bookkeeping, lifecycle history and generated columns. */
const NOT_COPIED: ReadonlySet<string> = new Set([
  "id", "owner_id", "created_at", "updated_at", "published_at", "itinerary_days", "payment_milestones_count", "transport_requirements_count",
  "inclusions_count", "exclusions_count", "included_services_count", "document_requirements_count", "group_readiness_checklist_count",
  "archived_at", "duplicated_from", "previous_status", "published_version_id",
]);

/** `value` cut to at most `max` characters, without leaving half of an emoji or a trailing space behind. */
function clip(value: string, max: number): string {
  return value.length <= max ? value : value.slice(0, max).replace(/[\uD800-\uDBFF]$/, "").trimEnd();
}

/** Clones every column except those in `NOT_COPIED`; the copy always lands as a Draft. */
export async function duplicatePackageAction(
  packageId: string,
): Promise<PackageActionResult> {
  const gate = await requirePackageCapability(
    "duplicatePackage",
    (can) => can.duplicatePackage,
  );
  if (!gate.ok) return gate;

  const parsedId = idSchema.safeParse(packageId);
  if (!parsedId.success) return { ok: false, error: "Invalid package reference." };

  const supabase = createClient(await cookies());
  const { data: source, error: readError } = await supabase
    .from("packages")
    .select("*")
    .eq("id", parsedId.data)
    .maybeSingle();

  if (readError) return { ok: false, error: describePackageWriteFailure(readError).error };
  if (!source) return { ok: false, error: "That package no longer exists." };
  if (!canRoleViewPackage(source.status, gate.role, source.owner_id, gate.user.id)) {
    return { ok: false, error: "You do not have permission to do that." };
  }
  const duplicateRefusal = await packageRateLimitRefusal(supabase, "duplicate");
  if (duplicateRefusal) return { ok: false, error: duplicateRefusal };

  const copyable: Record<string, unknown> = Object.fromEntries(
    Object.entries(source as Record<string, unknown>).filter(([column]) => !NOT_COPIED.has(column)),
  );

  // `internal_code` is unique per agency (packages_internal_code_agency_unique), so `-COPY`, then `-COPY-2`, `-COPY-3`, ... is tried until one is
  // free (finding B4). Title and code are shortened first, or the copy would be longer than a save accepts.
  const sourceCode = String(copyable.internal_code ?? "");
  const baseTitle = `${clip(String(copyable.title ?? ""), PACKAGE_LIMITS.title - " (Copy)".length)} (Copy)`;

  for (let attempt = 1; attempt <= 25; attempt++) {
    const suffix = attempt === 1 ? "-COPY" : `-COPY-${attempt}`;
    const internalCode = `${clip(sourceCode, PACKAGE_LIMITS.code - suffix.length)}${suffix}`;
    const { data, error } = await supabase
      .from("packages")
      .insert({
        ...copyable,
        title: baseTitle,
        internal_code: internalCode,
        status: "Draft",
        featured: false,
        owner_id: gate.user.id,
        duplicated_from: parsedId.data,
      })
      .select("id")
      .single();

    if (!error) {
      revalidatePackage(data.id);
      return { ok: true, packageId: data.id };
    }

    const isCodeCollision =
      error.code === "23505" && error.message.includes("packages_internal_code_agency_unique");
    if (!isCodeCollision) return { ok: false, error: describePackageWriteFailure(error).error };
    // Otherwise: that code is taken, loop and try the next suffix.
  }

  return {
    ok: false,
    error: "Could not find a free package code for the copy. Rename the source package's code and try again.",
  };
}

export type PackageDeleteImpactResult =
  | { ok: true; impact: PackageDeleteImpact; code: string; updatedAt: string }
  | { ok: false; error: string };

/** What deleting a package would touch, for the confirmation dialog: what blocks it, and what would lose its link or be removed. ADMIN with deletePackage only. */
export async function getPackageDeleteImpactAction(packageId: string): Promise<PackageDeleteImpactResult> {
  const gate = await requirePackageCapability("deletePackage", (can) => can.deletePackage);
  if (!gate.ok) return { ok: false, error: gate.error };

  const parsedId = idSchema.safeParse(packageId);
  if (!parsedId.success) return { ok: false, error: "Invalid package reference." };

  const supabase = createClient(await cookies());
  const access = await requirePackageRow(parsedId.data, gate, supabase);
  if (!access.ok) return { ok: false, error: access.error };

  const { data, error } = await supabase.rpc("package_delete_impact", { p_package_id: parsedId.data });
  if (error) return { ok: false, ...mapLifecycleRpcError(error) };

  const code = (access.row.internal_code ?? "").trim() || parsedId.data.slice(0, 8);

  return { ok: true, impact: data as PackageDeleteImpact, code, updatedAt: access.row.updated_at };
}

const deletePackageInput = z.object({
  packageId: idSchema,
  /** The `updated_at` the person saw when the delete dialog opened. Required: a delete must not remove a version nobody has seen. */
  expectedUpdatedAt: z.string().min(1).max(64),
  /** The package code, typed by the person. */
  confirmCode: z.string().trim().min(1).max(64),
  reason: z.string().trim().min(1).max(500),
});

/**
 * Deletes a package: Draft or Archived only, the code typed to confirm, a reason, refused while groups, quotes or agent submissions refer to it. The
 * database function does the work, copies the package and its history into `package_deletions` first, and enforces every rule again
 * (supabase/migrations/20270120090600_packages_controlled_delete.sql).
 */
export async function deletePackageAction(input: unknown): Promise<{ ok: true } | { ok: false; error: string; code?: "STALE" }> {
  const gate = await requirePackageCapability("deletePackage", (can) => can.deletePackage);
  if (!gate.ok) return { ok: false, error: gate.error };

  const parsed = deletePackageInput.safeParse(input);
  if (!parsed.success) {
    if (parsed.error.issues.every((issue) => issue.path[0] === "expectedUpdatedAt")) {
      return { ok: false, code: "STALE", error: "This package changed elsewhere. Reload and try again." };
    }
    return { ok: false, error: "Type the package code and say why you are deleting it." };
  }

  const supabase = createClient(await cookies());
  const access = await requirePackageRow(parsed.data.packageId, gate, supabase);
  if (!access.ok) return { ok: false, error: access.error };

  const { error } = await supabase.rpc("delete_package", {
    p_package_id: parsed.data.packageId,
    p_expected_updated_at: parsed.data.expectedUpdatedAt,
    p_confirm_code: parsed.data.confirmCode,
    p_reason: parsed.data.reason,
  });
  if (error) return { ok: false, ...mapLifecycleRpcError(error) };

  revalidatePackageAndCatalogue(parsed.data.packageId);
  return { ok: true };
}

const authorisePackageExportInput = z.object({
  format: z.enum(["csv", "xlsx"]),
  rowCount: z.number().int().min(1).max(100000),
  /** What was filtered on screen, kept in the audit row. Short text values only. */
  filters: z.record(z.string().max(40), z.string().max(80)).refine((value) => Object.keys(value).length <= 12),
});

/**
 * Permission and audit for a catalogue export. The file itself is built in the browser from the list already loaded, so this is the only server round
 * trip: a few hundred bytes, which keeps the export quick on a slow connection. It checks the capability, applies the hourly limit and records who
 * exported what; if it fails, no file is built (supabase/migrations/20270120090700_packages_audited_export.sql).
 */
export async function authorisePackageExportAction(input: unknown): Promise<{ ok: true; remaining: number } | { ok: false; error: string }> {
  const gate = await requirePackageCapability("exportCatalogue", (can) => can.exportCatalogue);
  if (!gate.ok) return { ok: false, error: gate.error };

  const parsed = authorisePackageExportInput.safeParse(input);
  if (!parsed.success) return { ok: false, error: "There is nothing to export." };

  const supabase = createClient(await cookies());
  const { data, error } = await supabase.rpc("authorise_package_export", {
    p_format: parsed.data.format,
    p_row_count: parsed.data.rowCount,
    p_filters: parsed.data.filters,
  });
  if (error) return { ok: false, error: describePackageWriteFailure(error).error };

  const remaining = (data as { remaining?: unknown } | null)?.remaining;
  return { ok: true, remaining: typeof remaining === "number" ? remaining : 0 };
}

/* ── Reviewed changes to a live package (TASK-043) ───────────────────────── */

export type PackageChangeDecisionResult =
  | { ok: true; status: "APPROVED" | "REJECTED" | "WITHDRAWN" | "EXPIRED" }
  | { ok: false; error: string; code?: "STALE" };

const decideChangeInput = z.object({
  requestId: idSchema,
  approve: z.boolean(),
  note: z.string().trim().max(500).optional(),
});

/** Approve or reject another person's pending change. The database refuses your own request, an expired or already-decided one, and a package that has changed since. */
export async function decidePackageChangeAction(input: unknown): Promise<PackageChangeDecisionResult> {
  const gate = await requirePackageCapability("approvePackageChanges", (can) => can.approvePackageChanges);
  if (!gate.ok) return { ok: false, error: gate.error };

  const parsed = decideChangeInput.safeParse(input);
  if (!parsed.success) return { ok: false, error: "That decision could not be read." };

  const supabase = createClient(await cookies());
  const { data, error } = await supabase.rpc("decide_package_change", {
    p_request_id: parsed.data.requestId,
    p_approve: parsed.data.approve,
    p_note: parsed.data.note ?? null,
  });
  if (error) return { ok: false, ...mapLifecycleRpcError(error) };

  revalidatePackageAndCatalogue();
  const status = (data as { status?: string } | null)?.status;
  if (status === "APPROVED" || status === "REJECTED" || status === "EXPIRED") return { ok: true, status };
  return { ok: false, error: "The decision could not be recorded. Please try again." };
}

const withdrawChangeInput = z.object({
  requestId: idSchema,
  note: z.string().trim().max(500).optional(),
});

/** Cancel a pending change: the requester, or an approver. */
export async function withdrawPackageChangeAction(input: unknown): Promise<PackageChangeDecisionResult> {
  const gate = await requirePackageCapability("withdrawPackageChange", (can) => can.editPackage || can.approvePackageChanges);
  if (!gate.ok) return { ok: false, error: gate.error };

  const parsed = withdrawChangeInput.safeParse(input);
  if (!parsed.success) return { ok: false, error: "That request could not be read." };

  const supabase = createClient(await cookies());
  const { error } = await supabase.rpc("withdraw_package_change", {
    p_request_id: parsed.data.requestId,
    p_note: parsed.data.note ?? null,
  });
  if (error) return { ok: false, ...mapLifecycleRpcError(error) };

  revalidatePackage();
  return { ok: true, status: "WITHDRAWN" };
}

export type PackageApprovalPolicyResult =
  | { ok: true; moneyAndContract: boolean; bookingsAndOperations: boolean }
  | { ok: false; error: string };

/** Whether each tier of change currently needs a second person's approval, so the comparison dialog can say what will happen. Defaults to "needs approval". */
export async function getPackageApprovalPolicyAction(): Promise<PackageApprovalPolicyResult> {
  const gate = await requirePackageCapability("viewPackageApprovalPolicy", (can) => can.viewModule);
  if (!gate.ok) return { ok: false, error: gate.error };

  const { agencyId } = gate;
  if (!agencyId) return { ok: true, moneyAndContract: true, bookingsAndOperations: true };

  const supabase = createClient(await cookies());
  const { data, error } = await supabase
    .from("agency_settings")
    .select("package_approval_money_contract, package_approval_bookings_ops")
    .eq("agency_id", agencyId)
    .maybeSingle();
  if (error) return { ok: true, moneyAndContract: true, bookingsAndOperations: true };

  return {
    ok: true,
    moneyAndContract: data?.package_approval_money_contract ?? true,
    bookingsAndOperations: data?.package_approval_bookings_ops ?? true,
  };
}
