/**
 * Indexes over the in-memory store, so a pass that walks every group (or every
 * traveller) reads each collection once instead of rescanning it per item.
 *
 * A leaf module: types only.
 */

import type { DepartureGroupStore } from "@/lib/types/departure-groups";

/** Rows grouped by a key, each list in the rows' original order. */
export function groupRowsBy<T>(
  rows: readonly T[],
  keyOf: (row: T) => string,
): Map<string, T[]> {
  const grouped = new Map<string, T[]>();
  for (const row of rows) {
    const key = keyOf(row);
    const list = grouped.get(key);
    if (list) list.push(row);
    else grouped.set(key, [row]);
  }
  return grouped;
}

/**
 * One store per group holding only that group's rows, for the read and derive
 * passes (readiness, blockers, traveller state).
 *
 * The row objects are shared with `store`, so changing a row changes it there
 * too. The arrays are not: never add or remove rows through a slice.
 */
export function splitStoreByGroup(
  store: DepartureGroupStore,
): Map<string, DepartureGroupStore> {
  const byGroup = <T extends { departure_group_id: string }>(
    rows: readonly T[],
  ) => groupRowsBy(rows, (row) => row.departure_group_id);

  const snapshots = byGroup(store.snapshots);
  const pricing = byGroup(store.pricing);
  const flights = byGroup(store.flights);
  const accommodations = byGroup(store.accommodations);
  const transports = byGroup(store.transports);
  const bookings = byGroup(store.bookings);
  const pilgrims = byGroup(store.pilgrims);
  const pilgrimDocuments = byGroup(store.pilgrimDocuments);
  const readinessItems = byGroup(store.readinessItems);
  const roomAssignments = groupRowsBy(
    store.roomAssignments,
    (row) => row.accommodation_id,
  );

  return new Map(
    store.groups.map((group) => {
      const stays = accommodations.get(group.id) ?? [];
      return [
        group.id,
        {
          ...store,
          groups: [group],
          snapshots: snapshots.get(group.id) ?? [],
          pricing: pricing.get(group.id) ?? [],
          flights: flights.get(group.id) ?? [],
          accommodations: stays,
          roomAssignments: stays.flatMap(
            (stay) => roomAssignments.get(stay.id) ?? [],
          ),
          transports: transports.get(group.id) ?? [],
          bookings: bookings.get(group.id) ?? [],
          pilgrims: pilgrims.get(group.id) ?? [],
          pilgrimDocuments: pilgrimDocuments.get(group.id) ?? [],
          readinessItems: readinessItems.get(group.id) ?? [],
        },
      ];
    }),
  );
}
