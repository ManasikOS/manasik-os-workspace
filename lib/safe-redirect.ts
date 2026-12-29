/** Never contacted: only the base a candidate path is resolved against. */
const PLACEHOLDER_ORIGIN = "http://redirect.invalid";

/**
 * Only allow same-origin paths so a crafted `next=` parameter in an email link
 * can never bounce the user to another site.
 *
 * Resolved with the same URL parser browsers use, because prefix checks miss its quirks: it reads `/\\evil.com` as
 * `//evil.com` and drops tabs and newlines. Kept free of server imports so Client Components can use it too.
 */
export function safeRedirectPath(path: string | null | undefined, fallback = "/dashboard"): string {
  if (!path || !path.startsWith("/")) return fallback;
  try {
    return new URL(path, PLACEHOLDER_ORIGIN).origin === PLACEHOLDER_ORIGIN ? path : fallback;
  } catch {
    return fallback;
  }
}
