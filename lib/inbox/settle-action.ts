import { unstable_rethrow } from "next/navigation";

/** What a person sees when a server action never answered (network drop, timeout, a deploy in between). */
export const UNREACHABLE_ERROR = "Could not reach the server. Check your connection and try again.";

/**
 * A server action can reject instead of answering, which leaves a spinner running for ever. This turns a rejection into the same
 * error result the action uses for a refusal. A redirect or not-found thrown by Next is passed on.
 */
export async function settleAction<TResult extends { ok: boolean }>(
  call: () => Promise<TResult>,
  error: string = UNREACHABLE_ERROR,
): Promise<TResult | { ok: false; error: string }> {
  try {
    return await call();
  } catch (cause) {
    unstable_rethrow(cause);
    console.error("Server action did not answer:", cause instanceof Error ? cause.message : cause);
    return { ok: false, error };
  }
}
