import { describe, expect, it } from "vitest";

import { DASHBOARD_PANEL_IDS } from "@/lib/data/dashboard/dashboard-layout";
import { STAFF_ROLES } from "@/lib/access/departure-groups-access";

import {
  expectedBlocksFor,
  forbiddenBlocksFor,
  mustBePresentBlocksFor,
} from "./dashboard-expectations";

describe("expected blocks per role", () => {
  it.each(STAFF_ROLES)("%s: expected and forbidden partition every block", (role) => {
    const expected = expectedBlocksFor(role);
    const forbidden = forbiddenBlocksFor(role);
    expect([...expected, ...forbidden].sort()).toEqual([...DASHBOARD_PANEL_IDS].sort());
    for (const id of expected) expect(forbidden).not.toContain(id);
  });

  it.each(STAFF_ROLES)("%s: has at least one block to open on", (role) => {
    expect(mustBePresentBlocksFor(role).length).toBeGreaterThan(0);
  });

  // Independent of the registry: if someone edits the presets and the gates
  // together, these still say what must never be on a page.
  it("never puts money, sales or approvals on a GUIDE's page", () => {
    const forbidden = forbiddenBlocksFor("GUIDE");
    for (const id of [
      "collections",
      "revenue-trend",
      "pipeline",
      "approvals",
      "visa-queue",
      "document-review",
    ] as const) {
      expect(forbidden).toContain(id);
    }
  });

  it("puts the visa queue and document review on VISA's page", () => {
    expect(expectedBlocksFor("VISA")).toEqual(expect.arrayContaining(["visa-queue", "document-review"]));
  });
});
