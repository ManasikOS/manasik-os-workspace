"use client";

import { useCallback, useState } from "react";

/**
 * Where someone was on a screen (search, filter, page, scroll), kept so they
 * find it again on return. Held in this tab's memory only: nothing is written to
 * disk, a reload clears it, sign-out clears it, and each entry expires.
 */
const LIFETIME_MS = 30 * 60 * 1000;
const memory = new Map<string, { value: unknown; expiresAt: number }>();

export function recall<T>(key: string): T | undefined {
  const entry = memory.get(key);
  if (!entry) return undefined;
  if (entry.expiresAt <= Date.now()) {
    memory.delete(key);
    return undefined;
  }
  return entry.value as T;
}

export function remember(key: string, value: unknown): void {
  // The server's copy of this module is shared between requests.
  if (typeof window === "undefined") return;
  memory.set(key, { value, expiresAt: Date.now() + LIFETIME_MS });
}

export function forgetEverything(): void {
  memory.clear();
}

/** `useState` that survives the component being remounted. No key, no memory. */
export function useRemembered<T>(key: string | undefined, initial: T) {
  const [value, setValue] = useState<T>(
    () => (key ? recall<T>(key) : undefined) ?? initial,
  );
  const set = useCallback(
    (next: T | ((previous: T) => T)) =>
      setValue((previous) => {
        const resolved =
          typeof next === "function"
            ? (next as (value: T) => T)(previous)
            : next;
        if (key) remember(key, resolved);
        return resolved;
      }),
    [key],
  );
  return [value, set] as const;
}
