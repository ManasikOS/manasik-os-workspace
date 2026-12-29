/**
 * Runs the database part of a Server Action. An error thrown out of an action never reaches the dialog that called it, which then stays on its
 * "Saving…" state, so the failure is logged here and handed back as a plain message instead.
 */
export async function attempt<Value>(
  failureMessage: string,
  work: () => Promise<Value>,
): Promise<{ ok: true; value: Value } | { ok: false; error: string }> {
  try {
    return { ok: true, value: await work() };
  } catch (cause) {
    console.error(`[operations] ${failureMessage}`, cause);
    return { ok: false, error: failureMessage };
  }
}

/** The same, for work that already answers with its own `{ ok }` result: that result is passed through, and a thrown error becomes `ok: false`. */
export async function guarded<Result extends { ok: boolean }>(
  failureMessage: string,
  work: () => Promise<Result>,
): Promise<Result | { ok: false; error: string }> {
  const outcome = await attempt(failureMessage, work);
  return outcome.ok ? outcome.value : outcome;
}
