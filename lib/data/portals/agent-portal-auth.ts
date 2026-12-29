/**
 * Agent Portal authentication (v1) — email magic-link sign-in backed by
 * Supabase's own `auth.users`, linked to `sales_agents.portal_user_id`. See
 * `supabase/migrations/20261030090000_agent_portal_auth.sql` for the RLS
 * model this relies on.
 *
 * The link between a fresh Supabase auth session and a `sales_agents` row
 * can only be written with the admin client: before it exists, the
 * signed-in user has no RLS access to `sales_agents` at all (they are
 * neither staff nor yet a linked portal agent) — the same chicken-and-egg
 * problem `linkPortalPilgrimIfNeeded` solves in `lib/data/portals/pilgrim-portal-auth.ts`.
 */

import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import { emailIlikePattern, isSameEmail, newestInvitationFirst } from "@/lib/data/portals/portal-email";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Db = SupabaseClient<any, any, any>;
/* eslint-enable @typescript-eslint/no-explicit-any */

export interface PortalAgentSession {
  id: string;
  agencyId: string;
  name: string;
  agencyName: string | null;
  status: string;
}

interface InvitedAgent {
  id: string;
  portalUserId: string | null;
  invitedAt: string | null;
}

/** Every active sales agent with this exact email who was invited to the portal, newest invitation first (two agencies may use the same agent). */
export async function findInvitedAgents(admin: Db, email: string): Promise<InvitedAgent[]> {
  const { data, error } = await admin
    .from("sales_agents")
    .select("id, contact_email, portal_user_id, portal_invited_at")
    .ilike("contact_email", emailIlikePattern(email))
    .eq("status", "ACTIVE")
    .not("portal_invited_at", "is", null);
  if (error) {
    console.error("[agent-portal] agent lookup by email failed", { message: error.message });
    return [];
  }

  return newestInvitationFirst(
    ((data ?? []) as { id: string; contact_email: string | null; portal_user_id: string | null; portal_invited_at: string | null }[])
      .filter((row) => isSameEmail(row.contact_email, email))
      .map((row) => ({ id: row.id, portalUserId: row.portal_user_id, invitedAt: row.portal_invited_at })),
  );
}

/**
 * Links the given auth user to the sales agent invited under this email, if
 * one exists and isn't linked to someone else already. Idempotent — safe to
 * call on every portal page load. Does nothing (and is not an error) when no
 * invited agent matches this email, e.g. an arbitrary visitor who signed
 * themselves in with an email that was never invited.
 *
 * One auth user can be linked to one agent only (unique index), so when several
 * are invited under the same email the newest invitation is used.
 */
export async function linkPortalAgentIfNeeded(admin: Db, userId: string, email: string): Promise<void> {
  const { data: linked, error: linkedError } = await admin.from("sales_agents").select("id").eq("portal_user_id", userId).maybeSingle();
  if (linkedError) {
    console.error("[agent-portal] linked agent lookup failed", { message: linkedError.message });
    return;
  }
  if (linked) return;

  // Only an explicitly invited, still-active agent can complete sign-in — an
  // email that matches an agent record but was never invited stays unlinked.
  const available = (await findInvitedAgents(admin, email)).filter((row) => row.portalUserId === null);
  const agent = available[0];
  if (!agent) return;
  if (available.length > 1) {
    console.warn("[agent-portal] several agents are invited under one email; using the newest invitation", {
      agentIds: available.map((row) => row.id),
    });
  }

  const { data: updated, error: linkError } = await admin
    .from("sales_agents")
    .update({ portal_user_id: userId })
    .eq("id", agent.id)
    .is("portal_user_id", null)
    .select("id")
    .maybeSingle();
  if (linkError || !updated) {
    console.error("[agent-portal] agent could not be linked", { agentId: agent.id, message: linkError?.message });
  }
}

/** The signed-in portal agent's own record, via their session client (RLS-scoped) — null if not linked (or not signed in at all). */
export async function getPortalAgentSession(client: Db): Promise<PortalAgentSession | null> {
  const {
    data: { user },
  } = await client.auth.getUser();
  if (!user) return null;

  const { data, error } = await client
    .from("sales_agents")
    .select("id, agency_id, name, agency_name, status")
    .eq("portal_user_id", user.id)
    .maybeSingle();
  if (error || !data) return null;

  return {
    id: data.id,
    agencyId: data.agency_id,
    name: data.name,
    agencyName: data.agency_name,
    status: data.status,
  };
}

/** The agency's own currency, for commission amounts (accruals store no currency). Read via admin client: a portal agent has no RLS access to agency_settings. */
export async function loadAgencyCurrency(admin: Db, agencyId: string): Promise<string | null> {
  const { data, error } = await admin
    .from("agency_settings")
    .select("default_currency")
    .eq("agency_id", agencyId)
    .eq("singleton", true)
    .maybeSingle();
  if (error) console.error("[agent-portal] agency currency could not be read", { message: error.message });
  return (data?.default_currency as string | undefined) ?? null;
}
