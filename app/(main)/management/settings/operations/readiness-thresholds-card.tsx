import { CRITICAL_FLAG_LABELS } from "@/lib/data/settings/settings-copy";
import type { CriticalFlags } from "@/lib/types/settings";

import { Field } from "../components/field";
import { SettingToggleList, SettingToggleRow } from "../components/setting-toggle-row";
import { SettingsGroup } from "../components/settings-group";
import { InputGroupInput } from "@/components/ui/input-group";
import { UI_TEXT } from "@/design-tokens";


export function ReadinessThresholdsCard({
  readyThreshold,
  atRiskThreshold,
  onReadyChange,
  onAtRiskChange,
  criticalFlags,
  onCriticalFlagChange,
  canEdit,
  fieldErrors,
}: {
  readyThreshold: number;
  atRiskThreshold: number;
  onReadyChange: (value: number) => void;
  onAtRiskChange: (value: number) => void;
  criticalFlags: CriticalFlags;
  onCriticalFlagChange: (key: keyof CriticalFlags, next: boolean) => void;
  canEdit: boolean;
  fieldErrors: Record<string, string>;
}) {
  return (
    <SettingsGroup title="Group readiness status">
      <div className="grid grid-cols-1 @xl/settings:grid-cols-2 gap-3">
        <Field
          label="Ready threshold"
          error={fieldErrors.readinessReadyThreshold}
        >
            <InputGroupInput
              type="number"
              min={0}
              max={100}
              value={readyThreshold}
              onChange={(e) => onReadyChange(Number(e.target.value))}
              disabled={!canEdit}
            />
        </Field>
        <Field
          label="At Risk threshold"
          error={fieldErrors.readinessAtRiskThreshold}
        >
            <InputGroupInput
              type="number"
              min={0}
              max={100}
              value={atRiskThreshold}
              onChange={(e) => onAtRiskChange(Number(e.target.value))}
              disabled={!canEdit}
            />
        </Field>
      </div>
      <p className={UI_TEXT.meta}>Groups below {atRiskThreshold}% are marked blocked.</p>

      <SettingToggleList>
        {(Object.keys(CRITICAL_FLAG_LABELS) as (keyof CriticalFlags)[]).map(
          (key) => (
            <SettingToggleRow
              key={key}
              label={CRITICAL_FLAG_LABELS[key]}
              checked={criticalFlags[key]}
              onCheckedChange={(next) => onCriticalFlagChange(key, next)}
              disabled={!canEdit}
            />
          ),
        )}
      </SettingToggleList>
    </SettingsGroup>
  );
}
