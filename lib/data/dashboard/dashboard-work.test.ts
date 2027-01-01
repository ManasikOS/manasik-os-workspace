import { describe, expect, it } from "vitest";

import { buildAttentionItems, needsDepartureRecord } from "@/lib/data/dashboard/dashboard-work";
import type { OperationsBlocker, OperationsGroupSummary } from "@/lib/types/operations";

function blocker(overrides: Partial<OperationsBlocker>): OperationsBlocker {
  return {
    id: "b",
    groupId: "g",
    groupName: "March Umrah",
    daysUntilDeparture: 40,
    urgency: "WARNING",
    title: "3 travellers need passport checks",
    domain: "VISA",
    actionLabel: "Review passports",
    href: "/departure-groups/g?tab=documents&blocker=x",
    owner: null,
    dueAt: null,
    overdue: false,
    ...overrides,
  } as OperationsBlocker;
}

const group = (overrides: Partial<OperationsGroupSummary>): OperationsGroupSummary =>
  ({ groupStatus: "PREPARING", daysUntilDeparture: 40, blockers: [], ...overrides }) as OperationsGroupSummary;

const build = (groups: OperationsGroupSummary[], role: "ADMIN" | "FINANCE" = "ADMIN") =>
  buildAttentionItems({ groups, role, leadItems: [], refundsPending: null });

describe("buildAttentionItems", () => {
  it("lists one row per departure, led by the overdue blocker", () => {
    const rows = build([
      group({ blockers: [blocker({ id: "later" }), blocker({ id: "late", overdue: true, dueAt: "2026-01-01T00:00:00Z" })] }),
    ]);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ id: "late", more: 1, action: "Review passports", tone: "danger" });
    expect(rows[0].href).toContain("blocker=x");
  });

  it("shows a specialist only their own team's exceptions", () => {
    expect(build([group({ blockers: [blocker({})] })], "FINANCE")).toEqual([]);
  });

  it("keeps the inquiry queue off desks that do not sell", () => {
    const leadItems = [{ id: "lat-not-contacted", title: "", count: 2, severity: "warning" as const, destination: "/leads" }];
    const rowsFor = (role: "ADMIN" | "FINANCE" | "VISA") => buildAttentionItems({ groups: [], role, leadItems, refundsPending: null });
    expect(rowsFor("ADMIN")).toHaveLength(1);
    expect(rowsFor("FINANCE")).toEqual([]);
    expect(rowsFor("VISA")).toEqual([]);
  });

  it("leaves out groups whose scheduled date has passed", () => {
    const stale = group({ daysUntilDeparture: -3, blockers: [blocker({})] });
    expect(build([stale])).toEqual([]);
    expect(needsDepartureRecord(stale)).toBe(true);
  });
});
