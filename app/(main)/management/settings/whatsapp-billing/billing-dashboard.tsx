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
    <div className="flex flex-col gap-6">
      {hasUsage ? (
        <KpiRow columns={summary.metaVsAttributedVariance === null ? 2 : 3}>
          <KpiCard
            title="WhatsApp spend this month"
            value={formatMoney(summary.monthToDateCost, summary.currency)}
            desc={budget?.monthly_budget && budgetPercent !== null
              ? budgetPercent + "% of " + formatMoney(budget.monthly_budget, budget.currency) + " budget"
              : "See WhatsApp Manager for final charges."}
            icon={<MessageCircle className="size-4 text-muted-foreground" aria-hidden="true" />}
          />
          <KpiCard
            title="AI agent costs"
            value={formatMoney(summary.aiCostUsd, "USD")}
            desc={<>{summary.aiConversationCount} {summary.aiConversationCount === 1 ? "conversation" : "conversations"} this month</>}
            icon={<Bot className="size-4 text-muted-foreground" aria-hidden="true" />}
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
              icon={<Scale className="size-4 text-muted-foreground" aria-hidden="true" />}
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
                <h4 className="mb-2 text-sm font-medium">{title}</h4>
                <dl className="space-y-2">
                  {rows.slice(0, 8).map(({ category, cost, volume }) => (
                    <div key={category} className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm">
                      <dt className="wrap-anywhere">{category}</dt>
                      <dd className="text-muted-foreground">{formatMoney(cost, summary.currency)} · {volume} msgs</dd>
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
              <TableRow className="border-0! hover:bg-transparent">
                <TableHead>Category</TableHead>
                <TableHead>Region</TableHead>
                <TableHead>Range</TableHead>
                <TableHead>Effective</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {tiers.map((t) => (
                <TableRow key={t.id} className="border-0">
                  <TableCell>{t.pricing_category}</TableCell>
                  <TableCell>{t.region || "—"}</TableCell>
                  <TableCell>
                    {t.tier_lower ?? "?"}–{t.tier_upper ?? "?"}
                  </TableCell>
                  <TableCell>{t.effective_month ?? "—"}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </SettingsGroup>
      )}

      {/* Budget */}
      <SettingsGroup title="Monthly budget and alerts">
        {canEditBudget ? (
          <div className="flex flex-col gap-3 max-w-sm">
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
            <Button size="sm" disabled={busy} onClick={handleSaveBudget} className="min-h-11 self-start">
              {busy ? "Saving…" : "Save budget"}
            </Button>
            {message && <p role="status" className="text-sm text-muted-foreground">{message}</p>}
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">
            {budget?.monthly_budget ? `Alerting at ${formatMoney(budget.monthly_budget, budget.currency)}/month.` : "No budget set."}
          </p>
        )}
      </SettingsGroup>
    </div>
  );
}
