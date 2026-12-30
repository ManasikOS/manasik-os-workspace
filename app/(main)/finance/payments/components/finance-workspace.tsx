"use client";

import Link from "next/link";

import PageHeader from "@/components/shared/page-header";
import { Tabs, TabsList, TabsTrigger } from "@/components/animate-ui/components/animate/tabs";
import { Button } from "@/components/ui/button";
import { Plus } from "lucide-react";
import { useProgressRouter as useRouter } from "@/hooks/use-progress-router";
import React, { useCallback, useMemo, useState } from "react";

import type { FinanceTabId } from "@/lib/access/finance-access";
import {
  FINANCE_PAGE_PATHS,
  FINANCE_RECEIVABLES_SUBVIEWS,
  financeReceivablesSubviewIsVisible,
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
import RemindersTab from "./tabs/reminders-tab";
import RecordPaymentDialog from "./record-payment-dialog";
import PaymentPlansView from "../../payment-plans/components/payment-plans-view";
import ProfitabilityView from "../../departure-profitability/components/profitability-view";
import DepartureFinancialSafetyView from "./departure-financial-safety-view";
import FinanceEvidenceIntake from "./finance-evidence-intake";
import { canReviewFinanceEvidence } from "@/lib/finance/evidence-matching";

const PAGE_HEADINGS: Record<FinanceWorkspaceView, { title: string; subTitle: string }> = {
  overview: { title: "Finance Overview", subTitle: "What needs attention today." },
  receivables: { title: "Collections", subTitle: "Balances, payment plans, receipts, invoices, refunds and reminders." },
  payables: { title: "Payables", subTitle: "Supplier commitments and payments due." },
  reconciliation: { title: "Banking", subTitle: "Match bank statement lines and close the month." },
  "departure-safety": { title: "Departure Finance", subTitle: "Which departures are at risk, and what each one earns." },
  "departure-pnl": { title: "Departure Finance", subTitle: "Which departures are at risk, and what each one earns." },
};

const DEPARTURE_VIEWS = ["departure-safety", "departure-pnl"] as const;
const DEPARTURE_VIEW_LABELS = { "departure-safety": "Safety", "departure-pnl": "Profit and loss" } as const;

const FINANCE_RECEIVABLES_SUBVIEW_LABELS: Record<FinanceReceivablesSubview, string> = {
  balances: "Balances",
  payments: "Payments",
  "payment-plans": "Payment Plans",
  invoices: "Invoices",
  adjustments: "Adjustments",
  reminders: "Reminders",
};

export default function FinanceWorkspace({
  initialNavigation,
}: {
  initialNavigation?: FinanceWorkspaceNavigation;
} = {}) {
  const { snapshot, can, role } = useFinance();
  const router = useRouter();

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
      const href = financeWorkspaceHref(nextNavigation);
      // Another Finance page gets its own history entry; a tab on this page replaces it.
      if (FINANCE_PAGE_PATHS[nextNavigation.view] !== FINANCE_PAGE_PATHS[navigation.view]) {
        router.push(href);
        return;
      }
      setNavigation(nextNavigation);
      router.replace(href, { scroll: false });
      if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "smooth" });
    },
    [router, navigation.view],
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
          case "reminders":
            return <RemindersTab />;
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
      default:
        return null;
    }
  };

  const heading = PAGE_HEADINGS[navigation.view];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        breadcrumb={[
          { title: "Home", link: "/dashboard" },
          { title: "Finance", link: "/finance" },
          ...(navigation.view === "overview" ? [] : [{ title: heading.title, link: FINANCE_PAGE_PATHS[navigation.view] }]),
        ]}
        title={heading.title}
        subTitle={heading.subTitle}
        action={
          <div className="flex items-center gap-2">
            {can.recordPayments && (navigation.view === "overview" || navigation.view === "receivables") && (
              <Button variant="secondary" onClick={() => setHeaderPaymentOpen(true)}>
                <Plus /> Record Payment
              </Button>
            )}
            {navigation.view === "payables" && (role === "ADMIN" || role === "CEO") && (
              <Button variant="outline" nativeButton={false} render={<Link href="/relationships/agent-portal?tab=commissions" />}>
                Agent commissions
              </Button>
            )}
          </div>
        }
      />

      <div className="flex flex-col gap-5">
        {navigation.view === "receivables" && (
          <Tabs
            value={navigation.subview}
            onValueChange={(value) => {
              const nextSubview = visibleReceivablesSubviews.find((subview) => subview === value);
              if (nextSubview) navigateToFinanceWorkspace({ view: "receivables", subview: nextSubview });
            }}
          >
            <TabsList className="flex-wrap h-auto">
              {visibleReceivablesSubviews.map((subview) => (
                <TabsTrigger key={subview} value={subview}>
                  {FINANCE_RECEIVABLES_SUBVIEW_LABELS[subview]}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
        )}

        {(navigation.view === "departure-safety" || navigation.view === "departure-pnl") && (
          <Tabs
            value={navigation.view}
            onValueChange={(value) => {
              const nextView = DEPARTURE_VIEWS.find((view) => view === value);
              if (nextView) navigateToFinanceWorkspace({ view: nextView });
            }}
          >
            <TabsList className="flex-wrap h-auto">
              {DEPARTURE_VIEWS.map((view) => (
                <TabsTrigger key={view} value={view}>
                  {DEPARTURE_VIEW_LABELS[view]}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
        )}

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
