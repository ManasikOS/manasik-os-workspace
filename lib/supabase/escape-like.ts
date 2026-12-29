/**
 * Escapes user input for `like` / `ilike`, so it is matched as typed rather
 * than as a pattern. `*` is PostgREST's alias for `%`, so it is escaped too.
 */
export function escapeLikePattern(value: string): string {
  return value.replace(/[\\%_*]/g, (character) => `\\${character}`);
}
