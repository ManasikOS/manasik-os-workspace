"use client";

import PageHeader from "@/components/shared/page-header";
import { Tabs, TabsList, TabsTrigger } from "@/components/animate-ui/components/animate/tabs";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Check, ChevronDown, Plus } from "lucide-react";
import { useProgressRouter as useRouter } from "@/hooks/use-progress-router";
import React, { useCallback, useMemo, useState } from "react";

import type { FinanceTabId } from "@/lib/access/finance-access";
import {
  FINANCE_RECEIVABLES_SUBVIEWS,
  FINANCE_WORKSPACE_VIEWS,
  financeReceivablesSubviewIsVisible,
  financeWorkspaceViewIsVisible,
  financeWorkspaceHref,
  type FinanceReceivablesSubview,
  type FinanceWorkspaceNavigation,
  type FinanceWorkspaceView,
} from "@/lib/finance/workspace-navigation";

import { useFinance } from "../finance-store";
import OverviewTab from "./tabs/overview-tab";
import ReceivablesTab from "./tabs/receivables-tab";
import PaymentsTab from "./tabs/payments-tab";
import InvoicesTab from "./tabs/invoices-tab";
import SupplierPayablesTab from "./tabs/supplier-payables-tab";
import RefundsTab from "./tabs/refunds-tab";
import ReconciliationTab from "./tabs/reconciliation-tab";
import { PayRunsTable } from "../../../payroll/components/pay-runs-table";
import RecordPaymentDialog from "./record-payment-dialog";
import PaymentPlansView from "../../payment-plans/components/payment-plans-view";
import ProfitabilityView from "../../departure-profitability/components/profitability-view";
import DepartureFinancialSafetyView from "./departure-financial-safety-view";
import FinanceEvidenceIntake from "./finance-evidence-intake";
import { canReviewFinanceEvidence } from "@/lib/finance/evidence-matching";

const FINANCE_WORKSPACE_VIEW_LABELS: Record<FinanceWorkspaceView, string> = {
  overview: "Overview",
  receivables: "Receivables",
  payables: "Payables",
  reconciliation: "Reconciliation",
  "departure-pnl": "Departure P&L",
  "departure-safety": "Departure Safety",
  payroll: "Payroll",
};

const FINANCE_RECEIVABLES_SUBVIEW_LABELS: Record<FinanceReceivablesSubview, string> = {
  balances: "Balances",
  payments: "Payments",
  "payment-plans": "Payment Plans",
  invoices: "Invoices",
  adjustments: "Adjustments",
};

export default function FinanceWorkspace({
  initialNavigation,
}: {
  initialNavigation?: FinanceWorkspaceNavigation;
} = {}) {
  const { snapshot, can, role } = useFinance();
  const router = useRouter();

  const visibleViews = useMemo(
    () => FINANCE_WORKSPACE_VIEWS.filter((view) => financeWorkspaceViewIsVisible(view, can)),
    [can],
  );
  const visibleReceivablesSubviews = useMemo(
    () => FINANCE_RECEIVABLES_SUBVIEWS.filter((subview) => financeReceivablesSubviewIsVisible(subview, can)),
    [can],
  );
  const [navigation, setNavigation] = useState<FinanceWorkspaceNavigation>(
    initialNavigation ?? { view: "overview" },
  );
  const [headerPaymentOpen, setHeaderPaymentOpen] = useState(false);

  const navigateToFinanceWorkspace = useCallback(
    (nextNavigation: FinanceWorkspaceNavigation) => {
      setNavigation(nextNavigation);
      router.replace(financeWorkspaceHref(nextNavigation), { scroll: false });
      if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "smooth" });
    },
    [router],
  );

  const navigateFromFinanceOverview = useCallback(
    (legacyTab: FinanceTabId) => {
      navigateToFinanceWorkspace(financeTabToNavigation(legacyTab));
    },
    [navigateToFinanceWorkspace],
  );

  const renderFinanceWorkspaceView = () => {
    switch (navigation.view) {
      case "overview":
        return <OverviewTab onNavigate={navigateFromFinanceOverview} onOpenDepartureSafety={() => navigateToFinanceWorkspace({ view: "departure-safety" })} />;
      case "receivables":
        switch (navigation.subview) {
          case "balances":
            return <ReceivablesTab />;
          case "payments":
            return (
              <div className="flex flex-col gap-6">
                {can.viewLedger && canReviewFinanceEvidence(role) && (
                  <FinanceEvidenceIntake highlightEvidenceId={navigation.evidenceId} />
                )}
                <PaymentsTab />
              </div>
            );
          case "invoices":
            return <InvoicesTab />;
          case "adjustments":
            return <RefundsTab />;
          case "payment-plans":
            return <PaymentPlansView milestones={snapshot.paymentPlanMilestones} can={can} nowIso={snapshot.nowIso} />;
        }
      case "payables":
        return <SupplierPayablesTab />;
      case "reconciliation":
        return <ReconciliationTab />;
      case "departure-pnl":
        return <ProfitabilityView groups={snapshot.departureProfitability} nowIso={snapshot.nowIso} />;
      case "departure-safety":
        return can.viewSupplierPayables ? <DepartureFinancialSafetyView results={snapshot.departureFinancialSafety} /> : null;
      case "payroll":
        return <PayRunsTable runs={snapshot.payRuns} />;
      default:
        return null;
    }
  };

  const isOverview = navigation.view === "overview";

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        breadcrumb={
          isOverview
            ? [{ title: "Home", link: "/dashboard" }, { title: "Finance Overview", link: "/finance" }]
            : [
                { title: "Home", link: "/dashboard" },
                { title: "Finance", link: "/finance" },
                { title: "Payments & Invoices", link: "/finance?view=receivables&subview=balances" },
              ]
        }
        title={isOverview ? "Finance Overview" : "Payments & Invoices"}
        subTitle={
          isOverview
            ? "Money owed, money due, and what needs action."
            : "Track customer collections, invoices, refunds, and supplier payables."
        }
        action={
          can.recordPayments && (
            <Button variant="secondary" onClick={() => setHeaderPaymentOpen(true)}>
              <Plus /> Record Payment
            </Button>
          )
        }
      />

      <div className="flex flex-col gap-5">
        {/* One tab row. Sections inside Receivables are a menu on the same line, not a second row. */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Scrolls sideways on its own when the tabs do not fit, so the page never does. */}
          <div className="max-w-full min-w-0 overflow-x-auto no-scrollbar">
            <Tabs
              value={navigation.view}
              onValueChange={(value) => {
                const nextView = visibleViews.find((view) => view === value);
                if (!nextView) return;
                navigateToFinanceWorkspace(
                  nextView === "receivables"
                    ? { view: "receivables", subview: "balances" }
                    : { view: nextView },
                );
              }}
            >
              <TabsList>
                {visibleViews.map((view) => (
                  <TabsTrigger key={view} value={view}>
                    {FINANCE_WORKSPACE_VIEW_LABELS[view]}
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>
          </div>

          {navigation.view === "receivables" && (
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button variant="outline" className="h-10 gap-2 bg-background shadow-xs">
                    {FINANCE_RECEIVABLES_SUBVIEW_LABELS[navigation.subview]}
                    <ChevronDown />
                  </Button>
                }
              />
              <DropdownMenuContent align="end" className="min-w-52">
                {visibleReceivablesSubviews.map((subview) => (
                  <DropdownMenuItem
                    key={subview}
                    onClick={() => navigateToFinanceWorkspace({ view: "receivables", subview })}
                  >
                    {FINANCE_RECEIVABLES_SUBVIEW_LABELS[subview]}
                    <Check className={navigation.subview === subview ? "size-4" : "invisible size-4"} />
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>


        <div className="min-h-100">{renderFinanceWorkspaceView()}</div>
      </div>

      {can.recordPayments && (
        <RecordPaymentDialog
          booking={null}
          headerLaunch={headerPaymentOpen}
          onClose={() => setHeaderPaymentOpen(false)}
        />
      )}
    </div>
  );
}

function financeTabToNavigation(tab: FinanceTabId): FinanceWorkspaceNavigation {
  switch (tab) {
    case "overview": return { view: "overview" };
    case "payments": return { view: "receivables", subview: "payments" };
    case "invoices": return { view: "receivables", subview: "invoices" };
    case "refunds": return { view: "receivables", subview: "adjustments" };
    case "supplier-payables": return { view: "payables" };
    case "reconciliation": return { view: "reconciliation" };
    default: return { view: "receivables", subview: "balances" };
  }
}
