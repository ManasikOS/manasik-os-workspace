import { describe, expect, it } from "vitest";

import { collapseActivity } from "./activity-feed";

const entry = (id: string, groupName: string, message: string) => ({
  id,
  groupName,
  message,
  actorName: "Aisha",
  createdAt: "2026-12-30T00:00:00Z",
});

describe("collapseActivity", () => {
  it("merges repeats across groups and drops the snapshot note", () => {
    const note = " Package configuration copied as an independent snapshot.";
    const lines = collapseActivity([
      entry("1", "March", "Departure Group created from Standard." + note),
      entry("2", "December", "Departure Group created from Standard." + note),
      entry("3", "December", "Booking created."),
    ]);

    expect(lines.map((line) => [line.id, line.message, line.groupNames])).toEqual([
      ["1", "Departure Group created from Standard.", ["March", "December"]],
      ["3", "Booking created.", ["December"]],
    ]);
  });
});
