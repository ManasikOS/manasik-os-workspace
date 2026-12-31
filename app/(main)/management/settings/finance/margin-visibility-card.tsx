import { SettingsGroup } from "../components/settings-group";
import { STAFF_ROLES, ROLE_LABELS } from "@/lib/access/departure-groups-access";
import type { StaffRole } from "@/lib/access/departure-groups-access";
import { MARGIN_VISIBILITY_ELIGIBLE_ROLES } from "@/lib/data/settings/settings-copy";

import { SettingToggleList, SettingToggleRow } from "../components/setting-toggle-row";
import { UnavailableNote } from "../components/unavailable-note";

/**
 * A role whose `capabilitiesForFinance()` / `capabilitiesForSuppliers()`
 * `viewCosts` is `false` renders unchecked and disabled here, no matter what
 * is stored — this switch can only narrow visibility from what the code
 * already grants, never widen it. See D4.
 */
export function MarginVisibilityCard({
  visibleRoles,
  onToggle,
  canEdit,
}: {
  visibleRoles: StaffRole[];
  onToggle: (role: StaffRole, next: boolean) => void;
  canEdit: boolean;
}) {
  return (
    <SettingsGroup
      title="Margin visibility"
      description="Allow internal cost / margin access"
    >
      <SettingToggleList>
        {STAFF_ROLES.map((role) => {
          const eligible = MARGIN_VISIBILITY_ELIGIBLE_ROLES.includes(role);
          return (
            <SettingToggleRow
              key={role}
              label={ROLE_LABELS[role]}
              checked={eligible && visibleRoles.includes(role)}
              onCheckedChange={eligible ? (next) => onToggle(role, next) : undefined}
              disabled={!canEdit || !eligible}
            />
          );
        })}
      </SettingToggleList>
      <UnavailableNote reason="Marketing, Operations, Visa and Guide can never see margin data from this switch — capability code already denies them cost fields regardless of this setting." />
    </SettingsGroup>
  );
}
