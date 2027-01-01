import { describe, expect, it } from "vitest";

import { STAFF_ROLES } from "@/lib/access/departure-groups-access";

import {
  DASHBOARD_KPI_CAP,
  DASHBOARD_KPI_ORDER,
  DASHBOARD_LAYOUTS,
  DASHBOARD_PANEL_IDS,
  emptyDashboardMessage,
  resolveDashboardLayout,
  type DashboardPanelId,
} from "./dashboard-layout";

const KNOWN = new Set<string>(DASHBOARD_PANEL_IDS);

describe("DASHBOARD_LAYOUTS", () => {
  it.each(STAFF_ROLES)("%s: ids are known and unique", (role) => {
    const ids = DASHBOARD_LAYOUTS[role];
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(KNOWN.has(id)).toBe(true);
  });

  it.each(STAFF_ROLES)("%s: opens on the stat tiles", (role) => {
    expect(DASHBOARD_LAYOUTS[role][0]).toBe("kpis");
  });

  it.each(STAFF_ROLES)("%s: stays within nine blocks", (role) => {
    expect(DASHBOARD_LAYOUTS[role].length).toBeLessThanOrEqual(9);
  });

  it("gives a GUIDE no finance, sales or approvals block", () => {
    const ids: DashboardPanelId[] = DASHBOARD_LAYOUTS.GUIDE;
    for (const id of ["collections", "revenue-trend", "pipeline", "approvals"] as const) expect(ids).not.toContain(id);
  });

  it("leads a GUIDE's page with their assigned departures", () => {
    expect(DASHBOARD_LAYOUTS.GUIDE[1]).toBe("upcoming-departures");
  });

  it("resolves an unrecognised role to the least-privileged preset", () => {
    expect(resolveDashboardLayout("SOMETHING_ELSE" as never)).toEqual(DASHBOARD_LAYOUTS.GUIDE);
  });
});

describe("DASHBOARD_KPI_ORDER", () => {
  it("caps the row at 6", () => {
    expect(DASHBOARD_KPI_CAP).toBe(6);
  });

  it.each(STAFF_ROLES)("%s: tile ids are unique and the list is no longer than the cap", (role) => {
    const ids = DASHBOARD_KPI_ORDER[role];
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.length).toBeLessThanOrEqual(DASHBOARD_KPI_CAP);
  });

  it("gives a GUIDE no finance or sales tile", () => {
    const finance = [
      "revenue",
      "collections-period",
      "outstanding-balance",
      "gross-margin",
      "overdue-balance",
      "refunds-pending",
      "supplier-payments-due",
      "new-inquiries",
      "open-quotes",
      "quote-booking-rate",
    ];
    for (const id of finance) expect(DASHBOARD_KPI_ORDER.GUIDE).not.toContain(id);
  });

  it("leads with booked value for a CEO and inquiries for marketing", () => {
    expect(DASHBOARD_KPI_ORDER.CEO[0]).toBe("revenue");
    expect(DASHBOARD_KPI_ORDER.MARKETING[0]).toBe("new-inquiries");
  });
});

describe("emptyDashboardMessage", () => {
  it.each(STAFF_ROLES)("names the %s role and tells the person who can fix it", (role) => {
    const message = emptyDashboardMessage(role);
    expect(message.toLowerCase()).toContain(role.toLowerCase());
    expect(message).toMatch(/administrator/i);
  });
});

describe("visa and document queues", () => {
  it("lead the VISA page and are shown to VISA and OPERATIONS only", () => {
    for (const id of ["visa-queue", "document-review"] as const) {
      const holders = STAFF_ROLES.filter((r) => DASHBOARD_LAYOUTS[r].includes(id));
      expect([...holders].sort()).toEqual(["OPERATIONS", "VISA"]);
    }
    expect(DASHBOARD_LAYOUTS.VISA.slice(1, 3)).toEqual(["visa-queue", "document-review"]);
  });
});
