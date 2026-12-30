import { describe, expect, it } from "vitest";

import { capabilitiesForOperations } from "@/lib/access/operations-access";
import type { OperationsSnapshot } from "@/lib/types/operations";

import { redactOperationsSnapshot } from "./operations-redaction";

const snapshot = {
  nowIso: "2026-09-27T00:00:00Z",
  loadWarnings: [],
  groups: [
    {
      paymentsOverdueCount: 2,
      blockers: [{ tab: "payments" }, { tab: "documents" }],
      emergencyPhone: "1",
      localCoordinatorPhone: "2",
      readinessCategories: [{ category: "PAYMENT" }, { category: "VISA" }],
    },
  ],
  tasks: [{ category: "FINANCE" }, { category: "OPERATIONS" }],
  supplierRows: [{}],
  flights: [{}],
  accommodations: [{}],
  transports: [{}],
  guideBoard: [{}],
  activity: [{}],
} as unknown as OperationsSnapshot;

const redactFor = (role: Parameters<typeof capabilitiesForOperations>[0]) =>
  redactOperationsSnapshot(snapshot, capabilitiesForOperations(role));

describe("redactOperationsSnapshot", () => {
  it("gives Marketing no logistics, money or contact details", () => {
    const view = redactFor("MARKETING");
    expect(view.flights).toEqual([]);
    expect(view.tasks).toEqual([]);
    expect(view.supplierRows).toEqual([]);
    expect(view.activity).toEqual([]);
    expect(view.groups[0]).toMatchObject({ paymentsOverdueCount: null, emergencyPhone: null });
    expect(view.groups[0].blockers).toEqual([{ tab: "documents" }]);
    expect(view.groups[0].readinessCategories).toEqual([{ category: "VISA" }]);
  });

  it("gives a Guide logistics without finance tasks or the supplier board", () => {
    const view = redactFor("GUIDE");
    expect(view.flights).toHaveLength(1);
    expect(view.tasks).toEqual([{ category: "OPERATIONS" }]);
    expect(view.supplierRows).toEqual([]);
  });

  it("leaves an Admin's snapshot whole", () => {
    expect(redactFor("ADMIN")).toEqual(snapshot);
  });
});
