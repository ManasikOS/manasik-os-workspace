import { InputGroupInput } from "@/components/ui/input-group";
import { SettingsGroup } from "../components/settings-group";

import { Field } from "../components/field";

/**
 * Every toggle here except session idle timeout is read-only — see F6 / D15.
 * Password policy, reset cadence, 2FA and unusual-login alerts are Supabase
 * Auth project settings, not something this application can enforce.
 */
export function AccountSecurityCard({
  sessionIdleTimeoutMinutes,
  onIdleTimeoutChange,
  canEdit,
}: {
  sessionIdleTimeoutMinutes: number;
  onIdleTimeoutChange?: (value: number) => void;
  canEdit: boolean;
}) {
  return (
    <SettingsGroup title="Account security" description="Manage password policies and two-factor authentication in Supabase Auth.">
      <div className="max-w-xs">
        <Field label="Sign out inactive users after (minutes)">
          <InputGroupInput
            type="number"
            min={5}
            value={sessionIdleTimeoutMinutes}
            onChange={(e) => onIdleTimeoutChange?.(Number(e.target.value))}
            disabled={!canEdit}
          />
        </Field>
      </div>
    </SettingsGroup>
  );
}
