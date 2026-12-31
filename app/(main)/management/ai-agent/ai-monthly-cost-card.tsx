import { UI_ROW, UI_TEXT } from "@/design-tokens";
import type { AiMonthToDateUsage } from "@/lib/ai/usage-rollup";
import { SettingsGroup } from "../settings/components/settings-group";

function formatMonthlyUsd(value: number): string {
  return new Intl.NumberFormat(undefined, {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: value > 0 && value < 1 ? 4 : 2,
  }).format(value);
}

/** Month-to-date AI spend for the whole agency, from the nightly `ai_usage_daily` rollup (MI0.1). */
export function AiMonthlyCostCard({ usage }: { usage: AiMonthToDateUsage }) {
  return (
    <SettingsGroup
      title={`AI cost so far this month (${usage.month})`}
      description={`${usage.runs.toLocaleString()} assistant calls across all features. Updated hourly, so the last hour may be missing.`}
    >
      <p className="text-2xl font-semibold tracking-tight tabular-nums">{formatMonthlyUsd(usage.costUsd)}</p>

      {usage.unpricedRuns > 0 && (
        <p className={UI_TEXT.meta}>
          {usage.unpricedRuns.toLocaleString()} calls used a model with no price on file and are not in this total, so the real cost is higher.
        </p>
      )}

      {usage.bySurface.length > 0 && (
        <ul className="divide-y divide-border/20">
          {usage.bySurface.map((entry) => (
            <li key={entry.surface} className={`${UI_ROW.split} py-2`}>
              <span className={UI_TEXT.bodyMuted}>{entry.surface}</span>
              <span className={UI_TEXT.figure}>{formatMonthlyUsd(entry.costUsd)}</span>
            </li>
          ))}
        </ul>
      )}
    </SettingsGroup>
  );
}
