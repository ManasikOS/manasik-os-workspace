"use client";

import Link from "next/link";
import React, { useMemo } from "react";

import SectionHeading from "@/components/shared/section-heading";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { computeFinanceKpis } from "@/lib/data/finance/finance";
import type { FinanceTabId } from "@/lib/access/finance-access";

import { buildReminderQueue } from "@/lib/finance/reminder-queue";
import { financeWorkspaceHref } from "@/lib/finance/workspace-navigation";

import { useFinance } from "../../finance-store";
import FinanceCashRiskBriefing from "../../../components/finance-overview-view";
import FinanceExceptionQueue from "../finance-exception-queue";
import FinanceMetrics from "../finance-metrics";

interface OverviewTabProps {
  onNavigate: (tab: FinanceTabId) => void;
  onOpenDepartureSafety: () => void;
}

export default function OverviewTab({ onNavigate, onOpenDepartureSafety }: OverviewTabProps) {
  const { snapshot, can } = useFinance();
  const waitingReminders = useMemo(
    () => buildReminderQueue(snapshot.paymentReminders, snapshot.paymentPlanMilestones).length,
    [snapshot],
  );
  const kpis = useMemo(() => computeFinanceKpis(snapshot.receivables, snapshot.payments, snapshot.supplierPayables, snapshot.refundsPendingByCurrency, snapshot.refundsPendingCount, snapshot.nowIso), [snapshot]);

  if (can.viewPaymentStatusOnly) {
    return (
        <FinanceExceptionQueue items={snapshot.exceptions.items} />
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <FinanceMetrics kpis={kpis} can={can} onOpen={onNavigate} />
      {can.sendReminders && waitingReminders > 0 && (
        <Card className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <SectionHeading
            title="Waiting for your approval"
            description={`${waitingReminders} payment reminder${waitingReminders === 1 ? " is" : "s are"} drafted and not yet sent.`}
          />
          <Button variant="outline" nativeButton={false} render={<Link href={financeWorkspaceHref({ view: "receivables", subview: "reminders" })} />}>
            Review reminders
          </Button>
        </Card>
      )}
      {can.viewSupplierPayables && (
        <Card className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <SectionHeading
            title="Departure safety"
            description={`${snapshot.departureFinancialSafety.filter((result) => result.status !== "HEALTHY").length} active departure${snapshot.departureFinancialSafety.filter((result) => result.status !== "HEALTHY").length === 1 ? "" : "s"} need review. Each result is source-backed and currency-separated.`}
          />
          <Button variant="outline" onClick={onOpenDepartureSafety}>Review departure safety</Button>
        </Card>
      )}
      <FinanceExceptionQueue items={snapshot.exceptions.items} />
      {can.viewLedger && <FinanceCashRiskBriefing />}
    </div>
  );
}
