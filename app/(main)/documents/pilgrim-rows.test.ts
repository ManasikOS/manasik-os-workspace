import { describe, expect, it } from "vitest";

import type { DocumentListItem } from "./types";
import { groupByPilgrim, matchPilgrims, sortPilgrims } from "./pilgrim-rows";

function doc(overrides: Partial<DocumentListItem>): DocumentListItem {
  return {
    documentId: "d1",
    pilgrimId: "p1",
    fullName: "Aisha",
    groupId: "g1",
    required: true,
    requiredByStage: "BEFORE_DEPARTURE",
    status: "NOT_SUBMITTED",
    aiVerdict: null,
    assignedToName: null,
    daysToDeparture: 20,
    daysUntilDue: null,
    isOverdue: false,
    isExpiringSoon: false,
    dueAt: null,
    lastActivityAt: "2026-01-01T00:00:00Z",
    ...overrides,
  } as DocumentListItem;
}

const documents = [
  doc({ documentId: "d1", status: "VERIFIED" }),
  doc({ documentId: "d2", dueAt: "2026-02-10" }),
  doc({ documentId: "d3", status: "REJECTED", dueAt: "2026-02-01", assignedToName: "Sam" }),
  doc({ documentId: "d4", status: "NOT_APPLICABLE" }),
  doc({ documentId: "d5", pilgrimId: "p2", fullName: "Bilal", status: "VERIFIED" }),
];

describe("groupByPilgrim", () => {
  it("makes one row per pilgrim with a summary of all their documents", () => {
    const [aisha, bilal] = groupByPilgrim(documents);

    expect(aisha).toMatchObject({
      pilgrimId: "p1",
      requiredTotal: 3,
      requiredVerified: 1,
      missing: 1,
      rework: 1,
      reviewers: ["Sam"],
    });
    expect(aisha.documents.map((d) => d.documentId)).toEqual(["d3", "d2", "d1", "d4"]);
    expect(aisha.nextDue?.documentId).toBe("d3");
    expect(bilal).toMatchObject({ requiredTotal: 1, requiredVerified: 1, priorityScore: 0 });
  });

  it("shows the next group to depart and counts the others", () => {
    const [row] = groupByPilgrim([
      doc({ documentId: "a", groupId: "g1", daysToDeparture: -3 }),
      doc({ documentId: "b", groupId: "g2", daysToDeparture: 40 }),
    ]);

    expect(row.group.groupId).toBe("g2");
    expect(row.otherGroupCount).toBe(1);
  });
});

describe("matchPilgrims", () => {
  it("lists a pilgrim once when any document matches, keeping the full summary", () => {
    const rows = matchPilgrims(groupByPilgrim(documents), [documents[1], documents[2]]);

    expect(rows).toHaveLength(1);
    expect(rows[0].matched.map((d) => d.documentId)).toEqual(["d3", "d2"]);
    expect(rows[0].documents).toHaveLength(4);
  });
});

describe("sortPilgrims", () => {
  it("keeps pilgrims with nothing due last in both directions", () => {
    const rows = groupByPilgrim(documents);

    for (const direction of ["asc", "desc"] as const) {
      expect(sortPilgrims(rows, { field: "dueAt", direction }).map((r) => r.pilgrimId)).toEqual(["p1", "p2"]);
    }
  });
});
