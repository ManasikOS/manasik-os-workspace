"use client";

import { useState } from "react";
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";

import { Bot, MessageCircle, Scale } from "lucide-react";
import { KpiCard, KpiRow } from "@/components/data-table/kpi-card";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { SettingsEmptyState, SettingsGroup } from "../components/settings-group";
import { InputGroupInput } from "@/components/ui/input-group";
import { Field } from "../components/field";
import { SettingToggleRow } from "../components/setting-toggle-row";
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { WhatsAppBillingBudgetRow, WhatsAppVolumeTierRow } from "@/lib/types/whatsapp";
import type { BillingSummary } from "@/lib/data/whatsapp/whatsapp-billing-view";
import { cn } from "@/lib/utils";

import { saveBillingBudget } from "./actions";
import { UI_ICON, UI_STACK, UI_TABLE, UI_TEXT } from "@/design-tokens";

const chartConfig = {
  cost: { label: "Cost", color: "var(--primary)" },
} satisfies ChartConfig;

function formatMoney(value: number, currency: string | null): string {
  if (!currency) return value.toFixed(2);
  try {
    return new Intl.NumberFormat(undefined, { style: "currency", currency }).format(value);
  } catch {
    return `${currency} ${value.toFixed(2)}`;
  }
}

export function BillingDashboard({
  summary,
  budget,
  tiers,
  canEditBudget,
  hasData,
}: {
  summary: BillingSummary;
  budget: WhatsAppBillingBudgetRow | null;
  tiers: WhatsAppVolumeTierRow[];
  canEditBudget: boolean;
  hasData: boolean;
}) {
  const [monthlyBudget, setMonthlyBudget] = useState(budget?.monthly_budget?.toString() ?? "");
  const [currency, setCurrency] = useState(budget?.currency ?? summary.currency ?? "USD");
  const [blockAt100, setBlockAt100] = useState(budget?.block_marketing_at_100 ?? false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const budgetPercent = budget?.monthly_budget ? Math.min(100, Math.round((summary.monthToDateCost / budget.monthly_budget) * 100)) : null;

  async function handleSaveBudget() {
    setBusy(true);
    const result = await saveBillingBudget({
      monthlyBudget: monthlyBudget.trim() ? Number(monthlyBudget) : null,
      currency,
      blockMarketingAt100: blockAt100,
    });
    setMessage(result.ok ? "Budget saved." : result.error);
    setBusy(false);
  }

  if (!hasData) {
    return <Card><SettingsEmptyState>Connect WhatsApp in Integrations to view usage and billing.</SettingsEmptyState></Card>;
  }

  const breakdowns = [
    { title: "By category", rows: summary.byCategory },
    { title: "By country", rows: summary.byCountry },
    { title: "By pricing type", rows: summary.byPricingType },
  ].filter(({ rows }) => rows.length > 0);
  const hasUsage = summary.daily.length > 0 || breakdowns.length > 0
    || summary.monthToDateCost !== 0 || summary.aiCostUsd !== 0
    || summary.aiConversationCount > 0 || summary.metaVsAttributedVariance !== null;

  return (
    <div className={UI_STACK.page}>
      {hasUsage ? (
        <KpiRow columns={summary.metaVsAttributedVariance === null ? 2 : 3}>
          <KpiCard
            title="WhatsApp spend this month"
            value={formatMoney(summary.monthToDateCost, summary.currency)}
            desc={budget?.monthly_budget && budgetPercent !== null
              ? budgetPercent + "% of " + formatMoney(budget.monthly_budget, budget.currency) + " budget"
              : "See WhatsApp Manager for final charges."}
            icon={<MessageCircle className={UI_ICON.mdMuted} aria-hidden="true" />}
          />
          <KpiCard
            title="AI agent costs"
            value={formatMoney(summary.aiCostUsd, "USD")}
            desc={<>{summary.aiConversationCount} {summary.aiConversationCount === 1 ? "conversation" : "conversations"} this month</>}
            icon={<Bot className={UI_ICON.mdMuted} aria-hidden="true" />}
          />
          {summary.metaVsAttributedVariance !== null && (
            <KpiCard
              title="Difference from CRM totals"
              value={formatMoney(Math.abs(summary.metaVsAttributedVariance), summary.currency)}
              desc={summary.metaVsAttributedVariance > 0.01
                ? "Meta reports higher spend than the CRM recorded."
                : summary.metaVsAttributedVariance < -0.01
                  ? "The CRM recorded higher spend than Meta reported."
                  : "Meta and CRM totals agree."}
              icon={<Scale className={UI_ICON.mdMuted} aria-hidden="true" />}
            />
          )}
        </KpiRow>
      ) : (
        <SettingsGroup title="Usage this month">
          <SettingsEmptyState>No WhatsApp usage has been recorded yet.</SettingsEmptyState>
        </SettingsGroup>
      )}

      {/* Trend */}
      {summary.daily.length > 0 && (
        <SettingsGroup
          title="Daily spend (last 30 days)"
          description={summary.currency ? `Amounts in ${summary.currency}.` : undefined}
        >
          <ChartContainer config={chartConfig} className="h-56 w-full">
            <BarChart data={summary.daily}>
              <CartesianGrid vertical={false} />
              <XAxis dataKey="day" tickLine={false} axisLine={false} tickFormatter={(v: string) => v.slice(5)} fontSize={11} />
              <YAxis tickLine={false} axisLine={false} fontSize={11} width={40} />
              <ChartTooltip content={<ChartTooltipContent />} />
              <Bar dataKey="cost" fill="var(--color-cost)" maxBarSize={32} radius={4} />
            </BarChart>
          </ChartContainer>
        </SettingsGroup>
      )}

      {breakdowns.length > 0 && (
        <SettingsGroup title="Usage breakdown">
          <div className={cn(
            "grid grid-cols-1 gap-5",
            breakdowns.length >= 2 && "@xl/settings:grid-cols-2",
            breakdowns.length === 3 && "@3xl/settings:grid-cols-3",
          )}>
            {breakdowns.map(({ title, rows }) => (
              <div key={title} className="min-w-0">
                <h4 className={`${UI_TEXT.labelMuted} mb-2`}>{title}</h4>
                <dl className="divide-y divide-border/20">
                  {rows.slice(0, 8).map(({ category, cost, volume }) => (
                    <div key={category} className="flex flex-wrap items-baseline justify-between gap-x-3 py-1.5">
                      <dt className={`${UI_TEXT.body} wrap-anywhere`}>{category}</dt>
                      <dd className={UI_TEXT.numberMuted}>{formatMoney(cost, summary.currency)} · {volume} msgs</dd>
                    </div>
                  ))}
                </dl>
              </div>
            ))}
          </div>
        </SettingsGroup>
      )}

      {/* Volume tiers */}
      {tiers.length > 0 && (
        <SettingsGroup title="Volume tiers">
          <Table>
            <TableHeader>
              <TableRow className={UI_TABLE.headerRow}>
                <TableHead className={UI_TABLE.headCompact}>Category</TableHead>
                <TableHead className={UI_TABLE.headCompact}>Region</TableHead>
                <TableHead className={UI_TABLE.headCompact}>Range</TableHead>
                <TableHead className={UI_TABLE.headCompact}>Effective</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className={UI_TABLE.body}>
              {tiers.map((t) => (
                <TableRow key={t.id} className="border-0">
                  <TableCell className={UI_TABLE.cellCompact}>{t.pricing_category}</TableCell>
                  <TableCell className={UI_TABLE.cellCompact}>{t.region || "—"}</TableCell>
                  <TableCell className={`${UI_TABLE.cellCompact} tabular-nums`}>
                    {t.tier_lower ?? "?"}–{t.tier_upper ?? "?"}
                  </TableCell>
                  <TableCell className={`${UI_TABLE.cellCompact} tabular-nums`}>{t.effective_month ?? "—"}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </SettingsGroup>
      )}

      {/* Budget */}
      <SettingsGroup title="Monthly budget and alerts">
        {canEditBudget ? (
          <div className={`${UI_STACK.md} max-w-sm`}>
            <div className="grid grid-cols-[minmax(0,1fr)_6rem] gap-3">
              <Field label="Monthly budget">
                <InputGroupInput inputMode="decimal" placeholder="e.g. 500" value={monthlyBudget} onChange={(e) => setMonthlyBudget(e.target.value)} />
              </Field>
              <Field label="Currency">
                <InputGroupInput maxLength={3} placeholder="USD" value={currency} onChange={(e) => setCurrency(e.target.value.toUpperCase())} />
              </Field>
            </div>
            <SettingToggleRow
              label="Pause marketing at the budget limit"
              description="Customer replies, utility templates and authentication templates stay available."
              checked={blockAt100}
              onCheckedChange={setBlockAt100}
              disabled={busy}
            />
            <Button size="sm" disabled={busy} onClick={handleSaveBudget} className="self-start max-sm:min-h-11">
              {busy ? "Saving…" : "Save budget"}
            </Button>
            {message && <p role="status" className={UI_TEXT.bodyMuted}>{message}</p>}
          </div>
        ) : (
          <p className={UI_TEXT.meta}>
            {budget?.monthly_budget ? `Alerting at ${formatMoney(budget.monthly_budget, budget.currency)}/month.` : "No budget set."}
          </p>
        )}
      </SettingsGroup>
    </div>
  );
}
