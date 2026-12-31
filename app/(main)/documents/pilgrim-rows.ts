/**
 * The Documents table shows one row per pilgrim. Queues, saved views, filters
 * and search still match individual documents; a pilgrim is listed when any of
 * theirs does, and the row summarises all of them.
 */

import { scoreDocument } from "@/lib/data/documents/documents";

import type { DocumentListItem } from "./types";
import { matchesQueue, type DocumentSort } from "./utils";

/** Neither verified nor waived: still needs someone to do something. */
export function isOpenDocument(item: DocumentListItem): boolean {
  return item.status !== "VERIFIED" && item.status !== "NOT_APPLICABLE";
}

export interface PilgrimDocumentsRow {
  pilgrimId: string;
  pilgrimReference: string;
  fullName: string;
  whatsappNumber: string;
  /** Every document this pilgrim has, the most urgent first. */
  documents: DocumentListItem[];
  /** The ones the current queue, view, filters and search picked out. */
  matched: DocumentListItem[];
  /** The group shown on the row: the next one to depart. */
  group: DocumentListItem;
  otherGroupCount: number;
  /** Required documents that have not been waived, and how many are verified. */
  requiredTotal: number;
  requiredVerified: number;
  missing: number;
  awaitingReview: number;
  rework: number;
  aiFlagged: number;
  expiringSoon: number;
  nextDue: DocumentListItem | null;
  reviewers: string[];
  lastActivityAt: string;
  priorityScore: number;
}

function urgency(item: DocumentListItem): number {
  if (item.status === "NOT_APPLICABLE") return 6;
  if (item.status === "REJECTED") return 0;
  if (matchesQueue(item, "AI Flagged")) return 1;
  if (item.status === "SUBMITTED") return 2;
  if (matchesQueue(item, "Missing")) return 3;
  if (item.isExpiringSoon) return 4;
  return 5;
}

/** Upcoming departures before past ones, nearest first. */
function departureRank(item: DocumentListItem): number {
  return item.daysToDeparture >= 0 ? item.daysToDeparture : 1_000_000 - item.daysToDeparture;
}

function summarise(documents: DocumentListItem[]): PilgrimDocumentsRow {
  const sorted = [...documents].sort(
    (a, b) => urgency(a) - urgency(b) || scoreDocument(b) - scoreDocument(a),
  );
  const open = sorted.filter(isOpenDocument);
  const group = [...(open.length ? open : sorted)].sort((a, b) => departureRank(a) - departureRank(b))[0];
  const required = sorted.filter((d) => d.required && d.status !== "NOT_APPLICABLE");
  const count = (queue: Parameters<typeof matchesQueue>[1]) =>
    sorted.filter((d) => matchesQueue(d, queue)).length;

  return {
    pilgrimId: group.pilgrimId,
    pilgrimReference: group.pilgrimReference,
    fullName: group.fullName,
    whatsappNumber: group.whatsappNumber,
    documents: sorted,
    matched: sorted,
    group,
    otherGroupCount: new Set(sorted.map((d) => d.groupId)).size - 1,
    requiredTotal: required.length,
    requiredVerified: required.filter((d) => d.status === "VERIFIED").length,
    missing: count("Missing"),
    awaitingReview: count("Awaiting Review"),
    rework: count("Rework Required"),
    aiFlagged: count("AI Flagged"),
    expiringSoon: count("Expiring Soon"),
    nextDue: open
      .filter((d) => d.dueAt)
      .reduce<DocumentListItem | null>(
        (next, d) => (!next || Date.parse(d.dueAt!) < Date.parse(next.dueAt!) ? d : next),
        null,
      ),
    reviewers: [...new Set(open.map((d) => d.assignedToName).filter((n): n is string => !!n))],
    lastActivityAt: sorted.reduce(
      (latest, d) => (Date.parse(d.lastActivityAt) > Date.parse(latest) ? d.lastActivityAt : latest),
      sorted[0].lastActivityAt,
    ),
    priorityScore: Math.max(0, ...open.map(scoreDocument)),
  };
}

export function groupByPilgrim(documents: DocumentListItem[]): PilgrimDocumentsRow[] {
  const byPilgrim = new Map<string, DocumentListItem[]>();
  for (const item of documents) {
    const list = byPilgrim.get(item.pilgrimId);
    if (list) list.push(item);
    else byPilgrim.set(item.pilgrimId, [item]);
  }
  return [...byPilgrim.values()].map(summarise);
}

/** The pilgrims with at least one of `matching`, each remembering which. */
export function matchPilgrims(
  pilgrims: PilgrimDocumentsRow[],
  matching: DocumentListItem[],
): PilgrimDocumentsRow[] {
  const ids = new Set(matching.map((d) => d.documentId));
  return pilgrims.flatMap((pilgrim) => {
    const matched = pilgrim.documents.filter((d) => ids.has(d.documentId));
    return matched.length ? [{ ...pilgrim, matched }] : [];
  });
}

export function sortPilgrims(rows: PilgrimDocumentsRow[], sort: DocumentSort): PilgrimDocumentsRow[] {
  const dir = sort.direction === "asc" ? 1 : -1;
  return [...rows].sort((a, b) => {
    switch (sort.field) {
      case "fullName":
        return a.fullName.localeCompare(b.fullName) * dir;
      case "departureDate":
        return (Date.parse(a.group.departureDate) - Date.parse(b.group.departureDate)) * dir;
      case "dueAt":
        // Nothing due goes last in both directions.
        if (!a.nextDue || !b.nextDue) return Number(!a.nextDue) - Number(!b.nextDue);
        return (Date.parse(a.nextDue.dueAt!) - Date.parse(b.nextDue.dueAt!)) * dir;
      case "lastActivityAt":
        return (Date.parse(a.lastActivityAt) - Date.parse(b.lastActivityAt)) * dir;
      case "priorityScore":
      default:
        return (a.priorityScore - b.priorityScore) * dir;
    }
  });
}
