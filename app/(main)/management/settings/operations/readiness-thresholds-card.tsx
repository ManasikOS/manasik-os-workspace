import { CRITICAL_FLAG_LABELS } from "@/lib/data/settings/settings-copy";
import type { CriticalFlags } from "@/lib/types/settings";

import { Field } from "../components/field";
import { SettingToggleRow } from "../components/setting-toggle-row";
import { SettingsGroup } from "../components/settings-group";
import { InputGroupInput } from "@/components/ui/input-group";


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
      <p className="text-sm text-muted-foreground">Groups below {atRiskThreshold}% are marked blocked.</p>

      <div className="flex flex-col gap-1 mt-3">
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
      </div>
    </SettingsGroup>
  );
}
