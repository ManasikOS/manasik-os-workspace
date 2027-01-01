import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ cookies: vi.fn(async () => ({})) }));
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn(() => ({})) }));

const buildOperationsSnapshot = vi.fn();
const loadAssignedGroupIds = vi.fn();
const loadTasksForStaff = vi.fn();
const loadLeadDashboardFacts = vi.fn();
const loadQuoteDashboardFacts = vi.fn();
const listAgencyOpenProposals = vi.fn();
const getCopilotDailySummary = vi.fn();
const loadFinanceReceivables = vi.fn();
const loadFinancePayments = vi.fn();
const loadRefundsPendingSummary = vi.fn();
const loadReportsFinanceSnapshot = vi.fn();
const loadReportsSalesSnapshot = vi.fn();
const loadReportsOverviewSnapshot = vi.fn();
const reportHandledError = vi.fn();
const loadVisaQueue = vi.fn();
const loadDocumentQueue = vi.fn();
const loadSupplierDirectory = vi.fn();

vi.mock("@/lib/observability/report-error", () => ({ reportHandledError: (...a: unknown[]) => reportHandledError(...a) }));
vi.mock("@/lib/data/visa/visa-repository", () => ({ loadVisaQueue: (...a: unknown[]) => loadVisaQueue(...a) }));
vi.mock("@/lib/data/documents/documents-repository", () => ({ loadDocumentQueue: (...a: unknown[]) => loadDocumentQueue(...a) }));
vi.mock("@/lib/data/suppliers/suppliers-repository", () => ({ loadSupplierDirectory: (...a: unknown[]) => loadSupplierDirectory(...a) }));
vi.mock("@/lib/data/operations/operations-repository", () => ({ buildOperationsSnapshot: (...a: unknown[]) => buildOperationsSnapshot(...a) }));
vi.mock("@/lib/data/team/team-repository", () => ({
  loadAssignedGroupIds: (...a: unknown[]) => loadAssignedGroupIds(...a),
  loadTasksForStaff: (...a: unknown[]) => loadTasksForStaff(...a),
}));
vi.mock("@/lib/data/leads/leads-repository", () => ({
  loadLeadDashboardFacts: (...a: unknown[]) => loadLeadDashboardFacts(...a),
  loadQuoteDashboardFacts: (...a: unknown[]) => loadQuoteDashboardFacts(...a),
}));
vi.mock("@/lib/data/departure-groups/departure-groups-agent", () => ({
  listAgencyOpenProposals: (...a: unknown[]) => listAgencyOpenProposals(...a),
  getCopilotDailySummary: (...a: unknown[]) => getCopilotDailySummary(...a),
}));
vi.mock("@/lib/data/payroll/payroll-repository", () => ({
  loadDashboardPayroll: vi.fn(async () => ({ currency: "LKR", runs: [], staff: [], fees: [] })),
}));
vi.mock("@/lib/data/finance/finance-repository", () => ({
  loadFinanceReceivables: (...a: unknown[]) => loadFinanceReceivables(...a),
  loadFinancePayments: (...a: unknown[]) => loadFinancePayments(...a),
  loadRefundsPendingSummary: (...a: unknown[]) => loadRefundsPendingSummary(...a),
}));
vi.mock("@/lib/data/reports/reports-repository", () => ({
  loadReportsFinanceSnapshot: (...a: unknown[]) => loadReportsFinanceSnapshot(...a),
  loadReportsSalesSnapshot: (...a: unknown[]) => loadReportsSalesSnapshot(...a),
  loadReportsOverviewSnapshot: (...a: unknown[]) => loadReportsOverviewSnapshot(...a),
}));

import { STAFF_ROLES } from "@/lib/access/departure-groups-access";
import { baseDashboardCapabilities, visibleBlocks, type DashboardCapabilities } from "@/lib/access/dashboard-access";
import { DASHBOARD_KPI_CAP, DASHBOARD_KPI_ORDER, DASHBOARD_LAYOUTS, type DashboardPanelId } from "@/lib/data/dashboard/dashboard-layout";

import { loadDashboardData } from "./dashboard-repository";

type Role = (typeof STAFF_ROLES)[number];

const FINANCE_LOADERS = [loadFinanceReceivables, loadFinancePayments, loadRefundsPendingSummary];

function caps(role: Role, overrides: { [K in keyof DashboardCapabilities]?: Partial<DashboardCapabilities[K]> } = {}): DashboardCapabilities {
  const base = baseDashboardCapabilities(role);
  return {
    finance: { ...base.finance, ...overrides.finance },
    leads: { ...base.leads, ...overrides.leads },
    operations: { ...base.operations, ...overrides.operations },
    reports: { ...base.reports, ...overrides.reports },
    departureGroups: { ...base.departureGroups, ...overrides.departureGroups },
    inbox: { ...base.inbox, ...overrides.inbox },
    visa: { ...base.visa, ...overrides.visa },
    documents: { ...base.documents, ...overrides.documents },
    suppliers: { ...base.suppliers, ...overrides.suppliers },
    quotes: { ...base.quotes, ...overrides.quotes },
    marketing: { ...base.marketing, ...overrides.marketing },
    payroll: { ...base.payroll, ...overrides.payroll },
  };
}

/** `blocks` defaults to what the role's page would actually render. */
function load(role: Role, c: DashboardCapabilities, blocks: DashboardPanelId[] = visibleBlocks(DASHBOARD_LAYOUTS[role], c)) {
  return loadDashboardData(role, "staff-1", "agency-1", "THIS_QUARTER", c, blocks);
}

beforeEach(() => {
  vi.clearAllMocks();
  buildOperationsSnapshot.mockResolvedValue({
    nowIso: new Date().toISOString(),
    groups: [],
    tasks: [],
    supplierRows: [],
    flights: [],
    accommodations: [],
    transports: [],
    guideBoard: [],
    activity: [],
  });
  loadAssignedGroupIds.mockResolvedValue([]);
  loadTasksForStaff.mockResolvedValue([]);
  loadLeadDashboardFacts.mockResolvedValue([]);
  loadQuoteDashboardFacts.mockResolvedValue([]);
  listAgencyOpenProposals.mockResolvedValue([]);
  getCopilotDailySummary.mockResolvedValue(null);
  loadFinanceReceivables.mockResolvedValue([
    {
      booking_id: "b1",
      primary_contact_name: "A. Pilgrim",
      primary_contact_phone: "0700000000",
      group_name: "Umrah Dec",
      outstanding_balance: 100000,
      currency: "LKR",
      overdue_amount: 0,
      overdue_milestone_count: 0,
      next_due_at: new Date(Date.now() + 3 * 86_400_000).toISOString(),
      next_milestone_amount: 50000,
    },
  ]);
  loadFinancePayments.mockResolvedValue([]);
  loadRefundsPendingSummary.mockResolvedValue({ count: 0 });
  loadReportsFinanceSnapshot.mockResolvedValue({ bookings: [], payments: [], groups: [], milestones: [] });
  loadReportsSalesSnapshot.mockResolvedValue({ leads: [] });
  loadVisaQueue.mockResolvedValue([]);
  loadDocumentQueue.mockResolvedValue([]);
  loadSupplierDirectory.mockResolvedValue([]);
  loadReportsOverviewSnapshot.mockResolvedValue({
    bookingsCurrent: [],
    bookingsPrevious: [],
    paymentsCurrent: [],
    paymentsPrevious: [],
    groups: [],
  });
});

describe("loadDashboardData — gating follows the capability bundle it is given", () => {
  it("builds every finance-flavoured section for an ADMIN with the built-in set", async () => {
    const data = await load("ADMIN", caps("ADMIN"));
    expect(data.collections).not.toBeNull();
    expect(data.businessHealth).not.toBeNull();
    expect(data.pipeline).not.toBeNull();
    expect(data.approvals).not.toBeNull();
  });

  it("omits collections and never calls a finance loader when a custom role has switched the ledger off — even on an ADMIN base", async () => {
    const data = await load("ADMIN", caps("ADMIN", { finance: { viewLedger: false } }));
    expect(data.collections).toBeNull();
    for (const loader of FINANCE_LOADERS) expect(loader).not.toHaveBeenCalled();
    expect(data.kpis.map((k) => k.id)).not.toContain("outstanding-balance");
    expect(data.kpis.map((k) => k.id)).not.toContain("collections-period");
  });

  it("omits Business Health and does not read the finance report when reports.viewFinance is off", async () => {
    const data = await load("ADMIN", caps("ADMIN", { reports: { viewFinance: false } }));
    expect(data.businessHealth).toBeNull();
    expect(loadReportsFinanceSnapshot).not.toHaveBeenCalled();
  });

  it("omits Pipeline and does not read the sales report when reports.viewSales is off", async () => {
    const data = await load("ADMIN", caps("ADMIN", { reports: { viewSales: false } }));
    expect(data.pipeline).toBeNull();
    expect(loadReportsSalesSnapshot).not.toHaveBeenCalled();
  });

  it("omits agent approvals and does not read proposals when Operations is off", async () => {
    const data = await load("ADMIN", caps("ADMIN", { operations: { viewModule: false } }));
    expect(data.approvals).toBeNull();
    expect(listAgencyOpenProposals).not.toHaveBeenCalled();
    expect(getCopilotDailySummary).not.toHaveBeenCalled();
  });

  it("does not read lead facts when Leads is off", async () => {
    const data = await load("ADMIN", caps("ADMIN", { leads: { viewModule: false } }));
    expect(loadLeadDashboardFacts).not.toHaveBeenCalled();
    expect(data.kpis.map((k) => k.id)).not.toContain("new-inquiries");
  });

  it.each(STAFF_ROLES)("built-in %s: which sections exist follows exactly that role's own capabilities", async (role) => {
    const c = caps(role);
    const data = await load(role, c);
    const blocks = visibleBlocks(DASHBOARD_LAYOUTS[role], c);
    const has = (id: DashboardPanelId) => blocks.includes(id);
    expect(data.collections !== null).toBe(c.finance.viewLedger && has("collections"));
    expect(data.businessHealth !== null).toBe(c.reports.viewFinance && has("revenue-trend"));
    expect(data.pipeline !== null).toBe(c.reports.viewSales && has("pipeline"));
    expect(data.approvals !== null).toBe(c.operations.viewModule && has("approvals"));
  });

  it("gives a GUIDE no finance or sales sections", async () => {
    const data = await load("GUIDE", caps("GUIDE"));
    expect(data.collections).toBeNull();
    expect(data.businessHealth).toBeNull();
    expect(data.pipeline).toBeNull();
  });
});

describe("loadDashboardData — a block that is not shown is not fetched", () => {
  const finance = [loadFinanceReceivables, loadFinancePayments, loadRefundsPendingSummary];
  const reports = [loadReportsFinanceSnapshot, loadReportsSalesSnapshot];
  const proposals = [listAgencyOpenProposals, getCopilotDailySummary];

  it("runs no finance, leads, reports or proposals loader for a GUIDE", async () => {
    await load("GUIDE", caps("GUIDE"));
    for (const loader of [...finance, ...reports, ...proposals, loadLeadDashboardFacts]) {
      expect(loader).not.toHaveBeenCalled();
    }
  });

  it("runs no sales-report and no proposals loader for FINANCE", async () => {
    await load("FINANCE", caps("FINANCE"));
    expect(loadReportsSalesSnapshot).not.toHaveBeenCalled();
    for (const loader of proposals) expect(loader).not.toHaveBeenCalled();
    expect(loadFinanceReceivables).toHaveBeenCalled();
  });

  it("skips the task read when My Day is not in the block list", async () => {
    await load("ADMIN", caps("ADMIN"), DASHBOARD_LAYOUTS.ADMIN.filter((b) => b !== "my-day"));
    expect(loadTasksForStaff).not.toHaveBeenCalled();
  });

  it("skips the finance report when revenue-trend is not in the block list", async () => {
    const data = await load("ADMIN", caps("ADMIN"), DASHBOARD_LAYOUTS.ADMIN.filter((b) => b !== "revenue-trend"));
    expect(loadReportsFinanceSnapshot).not.toHaveBeenCalled();
    expect(data.businessHealth).toBeNull();
  });
});

describe("loadDashboardData — skipped reads are 'unknown', never zero", () => {
  it("names the overdue balance in the status line when the ledger is read", async () => {
    loadFinanceReceivables.mockResolvedValue([
      {
        booking_id: "b1",
        primary_contact_name: "A",
        primary_contact_phone: "0",
        group_name: "G",
        outstanding_balance: 2_000_000,
        currency: "LKR",
        overdue_amount: 1_000_000,
        overdue_milestone_count: 1,
        next_due_at: new Date(Date.now() - 86_400_000).toISOString(),
        next_milestone_amount: 1_000_000,
      },
    ]);
    const data = await load("ADMIN", caps("ADMIN"));
    expect(data.statusLine.message).toContain("LKR 1M overdue");
    expect(data.statusLine.message).not.toContain("All clear");
  });

  it("produces no NaN and no finance figures when every optional read is skipped", async () => {
    const data = await load("ADMIN", caps("ADMIN"), ["upcoming-departures"]);
    expect(data.collections).toBeNull();
    expect(data.statusLine.message).not.toMatch(/NaN|undefined/);
    expect(data.kpis.every((k) => !/NaN|undefined/.test(`${k.value}${k.trend ?? ""}`))).toBe(true);
    expect(data.kpis.map((k) => k.id)).not.toContain("outstanding-balance");
  });
});

describe("loadDashboardData — the KPI row is the role's own", () => {
  it.each(STAFF_ROLES)("%s: tiles come only from its list, in its order, within the cap", async (role) => {
    const data = await load(role, caps(role));
    const order = DASHBOARD_KPI_ORDER[role];
    const ids = data.kpis.map((k) => k.id);
    expect(ids.length).toBeLessThanOrEqual(DASHBOARD_KPI_CAP);
    for (const id of ids) expect(order).toContain(id);
    expect(ids).toEqual(order.filter((id) => ids.includes(id)));
  });

  it("shows a CEO the collections and outstanding tiles but not the pilgrim-count tiles", async () => {
    const ids = (await load("CEO", caps("CEO"))).kpis.map((k) => k.id);
    expect(ids).toContain("collections-period");
    expect(ids).not.toContain("active-pilgrims");
  });

  it("lets a custom role with the ledger off lose the finance tiles even though its base role lists them", async () => {
    const ids = (await load("FINANCE", caps("FINANCE", { finance: { viewLedger: false } }))).kpis.map((k) => k.id);
    expect(ids).not.toContain("collections-period");
    expect(ids).not.toContain("outstanding-balance");
  });
});

describe("loadDashboardData - the new tiles read only what they need", () => {
  it("reads the Reports overview for a CEO, whose row lists revenue and gross margin", async () => {
    const data = await load("CEO", caps("CEO"));
    expect(loadReportsOverviewSnapshot).toHaveBeenCalledOnce();
    const ids = data.kpis.map((k) => k.id);
    expect(ids).toContain("revenue");
    expect(ids).toContain("gross-margin");
  });

  it("shows an unknown margin as an em dash for a CEO with no revenue booked yet", async () => {
    const data = await load("CEO", caps("CEO"));
    expect(data.kpis.find((k) => k.id === "gross-margin")?.value).toBe("\u2014");
  });

  it("reads no overview for MARKETING, OPERATIONS, VISA or GUIDE", async () => {
    for (const role of ["MARKETING", "OPERATIONS", "VISA", "GUIDE"] as const) {
      vi.clearAllMocks();
      await load(role, caps(role));
      expect(loadReportsOverviewSnapshot).not.toHaveBeenCalled();
    }
  });

  it("drops gross margin but keeps revenue when a custom role may not see cost and margin", async () => {
    const data = await load("CEO", caps("CEO", { reports: { viewCostAndMargin: false } }));
    const ids = data.kpis.map((k) => k.id);
    expect(ids).toContain("revenue");
    expect(ids).not.toContain("gross-margin");
  });

  it("drops both Reports tiles and skips the read when a custom role has the overview switched off", async () => {
    const data = await load("CEO", caps("CEO", { reports: { viewOverview: false } }));
    expect(loadReportsOverviewSnapshot).not.toHaveBeenCalled();
    const ids = data.kpis.map((k) => k.id);
    expect(ids).not.toContain("revenue");
    expect(ids).not.toContain("gross-margin");
  });

  it("counts a GUIDE's own open tasks", async () => {
    loadTasksForStaff.mockResolvedValue([{ id: "t1", title: "a", due_at: new Date().toISOString(), departure_group_id: "g", group_name: "G" }, { id: "t2", title: "b", due_at: new Date().toISOString(), departure_group_id: "g", group_name: "G" }]);
    const data = await load("GUIDE", caps("GUIDE"));
    const { overdue, dueToday, upcoming } = data.myDay;
    expect(overdue.length + dueToday.length + upcoming.length).toBe(2);
  });

  it("shows FINANCE the overdue amount and pending refunds from the reads it already makes", async () => {
    loadRefundsPendingSummary.mockResolvedValue({ count: 4 });
    const data = await load("FINANCE", caps("FINANCE"));
    expect(data.collections?.pendingRefundsCount).toBe(4);
    expect(data.collections?.overdue).toBeDefined();
  });
});

describe("loadDashboardData - one failed read degrades one block, not the page", () => {
  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("reports no block errors and no notice when every read succeeds", async () => {
    const data = await load("ADMIN", caps("ADMIN"));
    expect(data.blockErrors).toEqual({});
    expect(data.statusLine.message).not.toContain("couldn't be loaded");
  });

  it("marks only Collections when the receivables read throws, and still builds every other block", async () => {
    loadFinanceReceivables.mockRejectedValue(new Error("db down"));
    const data = await load("ADMIN", caps("ADMIN"));
    expect(data.blockErrors).toEqual({ collections: true });
    expect(data.collections).toBeNull();
    expect(data.businessHealth).not.toBeNull();
    expect(data.pipeline).not.toBeNull();
    expect(data.approvals).not.toBeNull();
  });

  it("marks Collections when the refunds read throws, rather than showing 0 pending refunds", async () => {
    loadRefundsPendingSummary.mockRejectedValue(new Error("db down"));
    const data = await load("ADMIN", caps("ADMIN"));
    expect(data.blockErrors.collections).toBe(true);
    expect(data.collections).toBeNull();
  });

  it("never lets a failed ledger read look like All clear", async () => {
    loadFinanceReceivables.mockRejectedValue(new Error("db down"));
    const data = await load("ADMIN", caps("ADMIN"));
    expect(data.statusLine.message).toContain("couldn't be loaded");
    expect(data.statusLine.message).not.toContain("All clear");
    expect(data.statusLine.tone).not.toBe("success");
  });

  it("marks Agent approvals when proposals cannot be read", async () => {
    listAgencyOpenProposals.mockRejectedValue(new Error("db down"));
    const data = await load("ADMIN", caps("ADMIN"));
    expect(data.blockErrors).toEqual({ approvals: true });
    expect(data.approvals).toBeNull();
  });

  it("marks Revenue trend when the finance report cannot be read", async () => {
    loadReportsFinanceSnapshot.mockRejectedValue(new Error("db down"));
    const data = await load("ADMIN", caps("ADMIN"));
    expect(data.blockErrors).toEqual({ "revenue-trend": true });
    expect(data.businessHealth).toBeNull();
  });

  it("marks Pipeline when the sales report cannot be read", async () => {
    loadReportsSalesSnapshot.mockRejectedValue(new Error("db down"));
    const data = await load("ADMIN", caps("ADMIN"));
    expect(data.blockErrors).toEqual({ pipeline: true });
  });

  it("marks My Day, not an empty list, when the person's tasks cannot be read", async () => {
    loadTasksForStaff.mockRejectedValue(new Error("db down"));
    const data = await load("GUIDE", caps("GUIDE"));
    expect(data.blockErrors).toEqual({ "my-day": true });
    expect(data.kpis.map((k) => k.id)).not.toContain("my-open-tasks");
  });

  it("drops only the Revenue and Margin tiles, with a notice, when the overview cannot be read", async () => {
    loadReportsOverviewSnapshot.mockRejectedValue(new Error("db down"));
    const data = await load("CEO", caps("CEO"));
    const ids = data.kpis.map((k) => k.id);
    expect(ids).not.toContain("revenue");
    expect(ids).not.toContain("gross-margin");
    expect(ids.length).toBeGreaterThan(0);
    expect(data.blockErrors).toEqual({});
    expect(data.statusLine.message).toContain("couldn't be loaded");
  });

  it("logs each failure and reports it as handled", async () => {
    loadReportsFinanceSnapshot.mockRejectedValue(new Error("db down"));
    await load("ADMIN", caps("ADMIN"));
    expect(console.error).toHaveBeenCalled();
    expect(reportHandledError).toHaveBeenCalledWith("dashboard.financeReport", expect.any(Error), expect.anything());
  });

  it("still fails the page when the Operations snapshot - what every block builds on - cannot be read", async () => {
    buildOperationsSnapshot.mockRejectedValue(new Error("db down"));
    await expect(load("ADMIN", caps("ADMIN"))).rejects.toThrow("db down");
  });

  it("does not mark a block the role does not render", async () => {
    loadReportsSalesSnapshot.mockRejectedValue(new Error("db down"));
    const data = await load("FINANCE", caps("FINANCE"));
    expect(loadReportsSalesSnapshot).not.toHaveBeenCalled();
    expect(data.blockErrors).toEqual({});
  });
});

describe("loadDashboardData - the visa queue", () => {
  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("reads the visa queue for VISA and builds the block", async () => {
    const data = await load("VISA", caps("VISA"));
    expect(loadVisaQueue).toHaveBeenCalledOnce();
    expect(data.visaQueue).not.toBeNull();
  });

  it("does not read it for ADMIN, CEO, FINANCE, MARKETING or GUIDE", async () => {
    for (const role of ["ADMIN", "CEO", "FINANCE", "MARKETING", "GUIDE"] as const) {
      vi.clearAllMocks();
      const data = await load(role, caps(role));
      expect(loadVisaQueue).not.toHaveBeenCalled();
      expect(data.visaQueue).toBeNull();
    }
  });

  it("does not read it when a custom role has the Visa module switched off", async () => {
    const data = await load("VISA", caps("VISA", { visa: { viewModule: false } }));
    expect(loadVisaQueue).not.toHaveBeenCalled();
    expect(data.visaQueue).toBeNull();
  });

  it("marks the block, not the page, when the queue cannot be read", async () => {
    loadVisaQueue.mockRejectedValue(new Error("db down"));
    const data = await load("VISA", caps("VISA"));
    expect(data.blockErrors["visa-queue"]).toBe(true);
    expect(data.visaQueue).toBeNull();
    expect(data.kpis.map((k) => k.id)).not.toContain("visa-pending");
  });
});

describe("loadDashboardData - document review", () => {
  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("reads the document queue for VISA and builds the block", async () => {
    const data = await load("VISA", caps("VISA"));
    expect(loadDocumentQueue).toHaveBeenCalledOnce();
    expect(data.documentReview).not.toBeNull();
  });

  it("does not read it for ADMIN, CEO, FINANCE, MARKETING or GUIDE", async () => {
    for (const role of ["ADMIN", "CEO", "FINANCE", "MARKETING", "GUIDE"] as const) {
      vi.clearAllMocks();
      const data = await load(role, caps(role));
      expect(loadDocumentQueue).not.toHaveBeenCalled();
      expect(data.documentReview).toBeNull();
    }
  });

  it("does not read it when a custom role has Documents switched off", async () => {
    const data = await load("VISA", caps("VISA", { documents: { viewModule: false } }));
    expect(loadDocumentQueue).not.toHaveBeenCalled();
    expect(data.documentReview).toBeNull();
  });

  it("marks the block, not the page, when the queue cannot be read", async () => {
    loadDocumentQueue.mockRejectedValue(new Error("db down"));
    const data = await load("VISA", caps("VISA"));
    expect(data.blockErrors["document-review"]).toBe(true);
    expect(data.documentReview).toBeNull();
    expect(data.kpis.map((k) => k.id)).not.toContain("docs-awaiting-review");
  });
});

describe("loadDashboardData - the supplier payables and quote blocks", () => {
  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("shows FINANCE the supplier payables block, passing its own capabilities so the loader strips hidden amounts", async () => {
    const data = await load("FINANCE", caps("FINANCE"));
    expect(data.supplierPayables).not.toBeNull();
    expect(loadSupplierDirectory.mock.calls[0][1]).toMatchObject({ viewCosts: true, viewPayments: true });
  });

  it("does not read the directory when a custom role has supplier payments switched off", async () => {
    await load("FINANCE", caps("FINANCE", { suppliers: { viewPayments: false } }));
    expect(loadSupplierDirectory).not.toHaveBeenCalled();
  });

  it("marks only the supplier block when the directory cannot be read", async () => {
    loadSupplierDirectory.mockRejectedValue(new Error("db down"));
    const data = await load("FINANCE", caps("FINANCE"));
    expect(data.blockErrors).toEqual({ "supplier-payables": true });
    expect(data.supplierPayables).toBeNull();
  });

  it("builds the quotes block for MARKETING from the module's open statuses", async () => {
    const soon = new Date(Date.now() + 86_400_000).toISOString();
    loadQuoteDashboardFacts.mockResolvedValue([
      { id: "a", reference: "Q-A", status: "SENT", valid_until: soon, sent_at: null, created_at: soon },
      { id: "b", reference: "Q-B", status: "DRAFT", valid_until: soon, sent_at: null, created_at: soon },
      { id: "c", reference: "Q-C", status: "ACCEPTED", valid_until: soon, sent_at: null, created_at: soon },
    ]);
    const data = await load("MARKETING", caps("MARKETING"));
    expect(data.quotePipeline?.open).toBe(2);
  });

  it("does not read quotes when a custom role has the Quotes module switched off", async () => {
    await load("MARKETING", caps("MARKETING", { quotes: { viewModule: false } }));
    expect(loadQuoteDashboardFacts).not.toHaveBeenCalled();
  });

  it("marks the quotes block when quotes cannot be read", async () => {
    loadQuoteDashboardFacts.mockRejectedValue(new Error("db down"));
    const data = await load("MARKETING", caps("MARKETING"));
    expect(data.blockErrors["quotes-expiring"]).toBe(true);
    expect(data.quotePipeline).toBeNull();
  });
});
