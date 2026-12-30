"use client";

import { useState } from "react";

import { ALL_FILTER_VALUE } from "@/components/data-table/filter-select";

/** State behind a table's `FilterMenu`: one value per group, `ALL` meaning unfiltered. */
export function useTableFilters<T extends object>(initial: T | (() => T)) {
  const [filters, setFilters] = useState<T>(initial);
  return {
    filters,
    setFilter: (key: keyof T, value: string) => setFilters((previous) => ({ ...previous, [key]: value })),
    clearFilters: () =>
      setFilters(
        (previous) => Object.fromEntries(Object.keys(previous).map((key) => [key, ALL_FILTER_VALUE])) as T,
      ),
  };
}
