import { UI_TEXT } from "@/design-tokens";

import { SettingsGroup } from "./components/settings-group";

export function UsageAllowanceCard({ planName, used, allowance, overageOptIn }: { planName: string; used: number; allowance: number | null; overageOptIn: boolean }) {
  const percent = allowance ? Math.round((used / allowance) * 100) : 0;

  return (
    <SettingsGroup title="Plan and AI allowance" description={`${planName} · ${overageOptIn ? "Overage enabled" : "Overage disabled"}`}>
      <div>
        <p className="text-2xl font-semibold tabular-nums">{used.toLocaleString()} / {allowance?.toLocaleString() ?? "Unlimited"}</p>
        <p className={UI_TEXT.meta}>AI-assisted conversations this billing period{allowance ? ` · ${percent}% used` : ""}</p>
      </div>
    </SettingsGroup>
  );
}
