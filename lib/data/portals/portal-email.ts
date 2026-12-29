/**
 * An exact, case-insensitive email match over PostgREST.
 *
 * `ilike` treats `%` and `_` (and PostgREST's own `*` alias, which cannot be escaped) as wildcards, so "a_b@x.com" also matches
 * "aXb@x.com". The pattern escapes what it can; `isSameEmail` then settles the match on the returned rows.
 */
export function emailIlikePattern(email: string): string {
  return email.trim().replace(/[\\%_]/g, "\\$&");
}

export function isSameEmail(stored: string | null | undefined, email: string): boolean {
  return Boolean(stored) && stored!.trim().toLowerCase() === email.trim().toLowerCase();
}

/** Newest invitation first, so one email invited by two agencies always resolves the same way. */
export function newestInvitationFirst<T extends { invitedAt: string | null }>(records: T[]): T[] {
  return [...records].sort((a, b) => (b.invitedAt ?? "").localeCompare(a.invitedAt ?? ""));
}
