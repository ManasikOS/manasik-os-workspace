"use client";

import React, { useMemo } from "react";

import SectionHeading from "@/components/shared/section-heading";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { computeFinanceKpis } from "@/lib/data/finance/finance";
import type { FinanceTabId } from "@/lib/access/finance-access";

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
  const kpis = useMemo(() => computeFinanceKpis(snapshot.receivables, snapshot.payments, snapshot.supplierPayables, snapshot.refundsPendingByCurrency, snapshot.refundsPendingCount, snapshot.nowIso), [snapshot]);

  if (can.viewPaymentStatusOnly) {
    return <FinanceExceptionQueue items={snapshot.exceptions.items} />;
  }

  const atRisk = snapshot.departureFinancialSafety.filter((result) => result.status !== "HEALTHY").length;

  return (
    <div className="flex flex-col gap-5">
      <FinanceMetrics kpis={kpis} can={can} onOpen={onNavigate} />
      <FinanceExceptionQueue items={snapshot.exceptions.items} />
      {can.viewSupplierPayables && (
        <Card>
          <SectionHeading
            title="Departure safety"
            description={
              atRisk === 0
                ? "No active departure needs a money check."
                : `${atRisk} active departure${atRisk === 1 ? " needs" : "s need"} a money check.`
            }
            act={<Button variant="outline" onClick={onOpenDepartureSafety}>View departures</Button>}
          />
        </Card>
      )}
      {can.viewLedger && <FinanceCashRiskBriefing />}
    </div>
  );
}
