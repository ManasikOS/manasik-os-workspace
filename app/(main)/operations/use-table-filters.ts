"use client";

import { useEffect, useState } from "react";

import { ALL_FILTER_VALUE } from "@/components/data-table/filter-select";

/** Filters chosen this session, by table. Written only in the browser. */
const remembered = new Map<string, object>();

/**
 * State behind a table's `FilterMenu`: one value per group, `ALL` meaning unfiltered.
 * `fresh` starts from `initial` instead of what was last chosen, for a jump that sets its own filter.
 */
export function useTableFilters<T extends object>(key: string, initial: T | (() => T), fresh = false) {
  const [filters, setFilters] = useState<T>(() => {
    const saved = fresh ? undefined : (remembered.get(key) as T | undefined);
    return saved ?? (typeof initial === "function" ? (initial as () => T)() : initial);
  });
  useEffect(() => {
    remembered.set(key, filters);
  }, [key, filters]);
  return {
    filters,
    setFilter: (name: keyof T, value: string) => setFilters((previous) => ({ ...previous, [name]: value })),
    clearFilters: () =>
      setFilters(
        (previous) => Object.fromEntries(Object.keys(previous).map((name) => [name, ALL_FILTER_VALUE])) as T,
      ),
  };
}
