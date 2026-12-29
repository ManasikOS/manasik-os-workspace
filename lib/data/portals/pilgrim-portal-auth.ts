/**
 * Pilgrim Portal authentication (v1) — email magic-link sign-in backed by
 * Supabase's own `auth.users`, linked to `pilgrims.portal_user_id`. See
 * `supabase/migrations/20261026090000_pilgrim_portal_auth.sql` for the RLS
 * model this relies on.
 *
 * The link between a fresh Supabase auth session and a `pilgrims` row can
 * only be written with the admin client: before it exists, the signed-in
 * user has no RLS access to `pilgrims` at all (they are neither staff nor
 * yet a linked portal pilgrim) — the same chicken-and-egg problem
 * `inviteStaff()` solves the same way in `lib/data/team/team-repository.ts`.
 */

import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import { emailIlikePattern, isSameEmail, newestInvitationFirst } from "@/lib/data/portals/portal-email";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Db = SupabaseClient<any, any, any>;
/* eslint-enable @typescript-eslint/no-explicit-any */

export interface PortalPilgrimSession {
  id: string;
  agencyId: string;
  fullName: string;
  reference: string;
}

interface InvitedPilgrim {
  id: string;
  portalUserId: string | null;
  accountId: string;
  accountStatus: "INVITED" | "ACTIVE";
  invitedAt: string | null;
}

/**
 * Every pilgrim with this exact email whose portal access is currently invited or active, newest invitation first.
 * More than one is normal: two agencies, or a family sharing an address.
 */
export async function findInvitedPilgrims(admin: Db, email: string): Promise<InvitedPilgrim[]> {
  const { data: pilgrims, error } = await admin
    .from("pilgrims")
    .select("id, email, portal_user_id")
    .ilike("email", emailIlikePattern(email));
  if (error) {
    console.error("[portal] pilgrim lookup by email failed", { message: error.message });
    return [];
  }

  const matches = ((pilgrims ?? []) as { id: string; email: string | null; portal_user_id: string | null }[]).filter((row) =>
    isSameEmail(row.email, email),
  );
  if (matches.length === 0) return [];

  const { data: accounts, error: accountsError } = await admin
    .from("portal_accounts")
    .select("id, pilgrim_id, status, invited_at")
    .in("pilgrim_id", matches.map((row) => row.id))
    .in("status", ["INVITED", "ACTIVE"]);
  if (accountsError) {
    console.error("[portal] portal account lookup failed", { message: accountsError.message });
    return [];
  }

  const portalUserByPilgrim = new Map(matches.map((row) => [row.id, row.portal_user_id]));
  return newestInvitationFirst(
    ((accounts ?? []) as { id: string; pilgrim_id: string; status: "INVITED" | "ACTIVE"; invited_at: string | null }[]).map((account) => ({
      id: account.pilgrim_id,
      portalUserId: portalUserByPilgrim.get(account.pilgrim_id) ?? null,
      accountId: account.id,
      accountStatus: account.status,
      invitedAt: account.invited_at,
    })),
  );
}

async function recordPortalSignIn(admin: Db, account: { id: string; status: string; pilgrimId: string }): Promise<void> {
  const now = new Date().toISOString();
  const { error } = await admin
    .from("portal_accounts")
    .update({
      status: "ACTIVE",
      activated_at: account.status === "ACTIVE" ? undefined : now,
      last_login_at: now,
      updated_at: now,
    })
    .eq("id", account.id)
    // Never lifts a revocation that landed after the account was read.
    .in("status", ["INVITED", "ACTIVE"]);
  if (error) {
    console.error("[portal] portal account could not be activated", { message: error.message });
    return;
  }

  await admin.from("portal_access_events").insert({
    pilgrim_id: account.pilgrimId,
    event_type: account.status === "INVITED" ? "ACTIVATED" : "LOGIN",
    actor_name: "Portal sign-in",
  });
}

/**
 * Links the given auth user to the pilgrim invited under this email, if one
 * exists and isn't linked to someone else already. Idempotent — safe to
 * call on every portal page load. Does nothing (and is not an error) when
 * no invited pilgrim matches this email, e.g. an arbitrary visitor who
 * signed themselves in with an email that was never invited.
 *
 * One auth user can be linked to one pilgrim only (unique index), so when several
 * are invited under the same email the newest invitation is used.
 */
export async function linkPortalPilgrimIfNeeded(admin: Db, userId: string, email: string): Promise<void> {
  const { data: linked, error: linkedError } = await admin.from("pilgrims").select("id").eq("portal_user_id", userId).maybeSingle();
  if (linkedError) {
    console.error("[portal] linked pilgrim lookup failed", { message: linkedError.message });
    return;
  }

  if (linked) {
    const { data: account, error: accountError } = await admin
      .from("portal_accounts")
      .select("id, status")
      .eq("pilgrim_id", linked.id)
      .maybeSingle();
    if (accountError || account?.status === "ACTIVE") return;
    // Re-invited while the link was still in place.
    if (account?.status === "INVITED") {
      await recordPortalSignIn(admin, { id: account.id, status: account.status, pilgrimId: linked.id });
      return;
    }
    // Revoked: release the link so another current invitation for this person can take it.
    const { error: releaseError } = await admin.from("pilgrims").update({ portal_user_id: null }).eq("id", linked.id);
    if (releaseError) {
      console.error("[portal] revoked pilgrim could not be unlinked", { message: releaseError.message });
      return;
    }
  }

  const available = (await findInvitedPilgrims(admin, email)).filter((row) => row.portalUserId === null);
  const pilgrim = available[0];
  if (!pilgrim) return;
  if (available.length > 1) {
    console.warn("[portal] several pilgrims are invited under one email; using the newest invitation", {
      pilgrimIds: available.map((row) => row.id),
    });
  }

  const { data: updated, error: linkError } = await admin
    .from("pilgrims")
    .update({ portal_user_id: userId })
    .eq("id", pilgrim.id)
    .is("portal_user_id", null)
    .select("id")
    .maybeSingle();
  if (linkError || !updated) {
    console.error("[portal] pilgrim could not be linked", { pilgrimId: pilgrim.id, message: linkError?.message });
    return;
  }

  await recordPortalSignIn(admin, { id: pilgrim.accountId, status: pilgrim.accountStatus, pilgrimId: pilgrim.id });
}

/**
 * The signed-in portal pilgrim's own record, via their session client (RLS-scoped) — null if not signed in, not linked, or
 * their portal access is not currently active (revoked).
 */
export async function getPortalSession(client: Db): Promise<PortalPilgrimSession | null> {
  const {
    data: { user },
  } = await client.auth.getUser();
  if (!user) return null;

  const { data, error } = await client
    .from("pilgrims")
    .select("id, agency_id, full_name, reference")
    .eq("portal_user_id", user.id)
    .maybeSingle();
  if (error || !data) return null;

  const { data: account, error: accountError } = await client
    .from("portal_accounts")
    .select("status")
    .eq("pilgrim_id", data.id)
    .maybeSingle();
  if (accountError || account?.status !== "ACTIVE") return null;

  return {
    id: data.id,
    agencyId: data.agency_id,
    fullName: data.full_name,
    reference: data.reference,
  };
}

/** Whether the portal is switched on for this pilgrim's agency (agency_settings.portal_active — the Danger Zone kill switch). Read via admin client since a portal pilgrim has no staff-level RLS access to agency_settings. */
export async function isPortalActiveForAgency(admin: Db, agencyId: string): Promise<boolean> {
  const { data } = await admin
    .from("agency_settings")
    .select("portal_active")
    .eq("agency_id", agencyId)
    .eq("singleton", true)
    .maybeSingle();
  return Boolean(data?.portal_active);
}
