/**
 * Who may see which Dashboard block — pure, client-safe, no I/O
 * (docs/modules/dashboard-role-blocks-spec.md §3, §7).
 *
 * The layout registry (`lib/data/dashboard/dashboard-layout.ts`) says which blocks a
 * role's page *prefers* and in what order; this file says whether the
 * signed-in person may see each one, from capabilities alone — never from
 * the role's name, so a custom role's saved overrides are honoured.
 * Resolving those capabilities (the database read) is
 * `lib/data/dashboard/dashboard-capabilities.ts`.
 */

import type { StaffRole } from "@/lib/access/departure-groups-access";
import { capabilitiesFor, type DepartureGroupCapabilities } from "@/lib/access/departure-groups-access";
import { capabilitiesForDocuments, type DocumentCapabilities } from "@/lib/access/documents-access";
import { capabilitiesForFinance, type FinanceCapabilities } from "@/lib/access/finance-access";
import { capabilitiesForInbox, type InboxCapabilities } from "@/lib/access/inbox-access";
import { capabilitiesForLeads, type LeadCapabilities } from "@/lib/access/leads-access";
import { capabilitiesForMarketing, type MarketingCapabilities } from "@/lib/access/marketing-access";
import { capabilitiesForOperations, type OperationsCapabilities } from "@/lib/access/operations-access";
import { capabilitiesForPayroll, type PayrollCapabilities } from "@/lib/access/payroll-access";
import { capabilitiesForQuotes, type QuotesCapabilities } from "@/lib/access/quotes-access";
import { capabilitiesForReports, type ReportsCapabilities } from "@/lib/access/reports-access";
import { capabilitiesForSuppliers, type SupplierCapabilities } from "@/lib/access/suppliers-access";
import { capabilitiesForVisa, type VisaCapabilities } from "@/lib/access/visa-access";
import type { DashboardPanelId } from "@/lib/data/dashboard/dashboard-layout";

/** The modules the Dashboard's blocks and loaders gate on. Extend alongside a block that needs another. */
export interface DashboardCapabilities {
  finance: FinanceCapabilities;
  leads: LeadCapabilities;
  operations: OperationsCapabilities;
  reports: ReportsCapabilities;
  departureGroups: DepartureGroupCapabilities;
  inbox: InboxCapabilities;
  visa: VisaCapabilities;
  documents: DocumentCapabilities;
  suppliers: SupplierCapabilities;
  quotes: QuotesCapabilities;
  marketing: MarketingCapabilities;
  payroll: PayrollCapabilities;
}

/** A base role's built-in set, before any custom-role override is merged in. */
export function baseDashboardCapabilities(role: StaffRole): DashboardCapabilities {
  return {
    finance: capabilitiesForFinance(role),
    leads: capabilitiesForLeads(role),
    operations: capabilitiesForOperations(role),
    reports: capabilitiesForReports(role),
    departureGroups: capabilitiesFor(role),
    inbox: capabilitiesForInbox(role),
    visa: capabilitiesForVisa(role),
    documents: capabilitiesForDocuments(role),
    suppliers: capabilitiesForSuppliers(role),
    quotes: capabilitiesForQuotes(role),
    marketing: capabilitiesForMarketing(role),
    payroll: capabilitiesForPayroll(role),
  };
}

/**
 * One gate per block. A block is absent — and its data not fetched — when
 * its gate is false; there is no greyed-out teaser.
 *
 * `kpis`, `my-day` and `attention-rail` have no module gate of their own: the
 * KPI row assembles only from sections that are themselves gated, My Tasks is
 * scoped to the signed-in staff member, and the attention list filters its
 * rows by the capabilities above.
 */
export const BLOCK_GATES: Record<DashboardPanelId, (caps: DashboardCapabilities) => boolean> = {
  kpis: () => true,
  "my-day": () => true,
  "attention-rail": () => true,
  "upcoming-departures": (c) => c.departureGroups.viewModule,
  "seat-fill-pace": (c) => c.departureGroups.viewModule,
  approvals: (c) => c.operations.viewModule,
  collections: (c) => c.finance.viewLedger,
  "revenue-trend": (c) => c.reports.viewFinance,
  // A role limited to payment blockers or payment proofs sees a filtered slice
  // on the module page; a block's counts would not match it, so it is not offered.
  "document-review": (c) => c.documents.viewModule && !c.documents.scopedToPaymentProof,
  "visa-queue": (c) => c.visa.viewModule && !c.visa.viewPaymentBlockersOnly,
  pipeline: (c) => c.reports.viewSales,
  "quotes-expiring": (c) => c.quotes.viewModule,
  "supplier-payables": (c) => c.suppliers.viewModule && c.suppliers.viewCosts && c.suppliers.viewPayments,
  "payroll-cost": (c) => c.payroll.viewModule,
  "pay-runs": (c) => c.payroll.viewModule,
  earnings: (c) => c.payroll.viewOwnEarnings,
};

/** `preset` filtered to what `caps` allow, order preserved. */
export function visibleBlocks(preset: readonly DashboardPanelId[], caps: DashboardCapabilities): DashboardPanelId[] {
  return preset.filter((id) => BLOCK_GATES[id](caps));
}
