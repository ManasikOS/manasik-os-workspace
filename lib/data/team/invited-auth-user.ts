import "server-only";

import type { SupabaseClient, User } from "@supabase/supabase-js";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Db = SupabaseClient<any, any, any>;
/* eslint-enable @typescript-eslint/no-explicit-any */

/** An invitation that creates the account stamps `invited_at` right after `created_at`, once its email has been handed over. */
const CREATED_BY_INVITE_WINDOW_MS = 60_000;

/**
 * Undoes `inviteUserByEmail()` after a later step failed, so the same email can be invited again.
 *
 * Supabase returns the EXISTING account when the address was invited before but never confirmed, possibly by another agency.
 * Deleting that one would cascade into their staff profile, so only an account this very invitation created is removed.
 */
export async function removeAccountCreatedByInvite(admin: Db, user: Pick<User, "id" | "created_at" | "invited_at">): Promise<void> {
  if (!user.invited_at) return;
  const ageAtInvite = Date.parse(user.invited_at) - Date.parse(user.created_at);
  if (!(ageAtInvite <= CREATED_BY_INVITE_WINDOW_MS)) return;

  const { data: profile, error: profileError } = await admin.from("staff_profiles").select("id").eq("id", user.id).maybeSingle();
  if (profileError || profile) return;

  const { error } = await admin.auth.admin.deleteUser(user.id);
  if (error) console.error("[invite] account left behind by a failed invitation could not be removed", { userId: user.id, message: error.message });
}
