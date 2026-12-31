import {
  PORTAL_FLAG_LABELS,
  PORTAL_FORBIDDEN_FIELDS,
} from "@/lib/data/settings/settings-copy";
import type { PortalFlags } from "@/lib/types/settings";

import { SettingsGroup } from "../components/settings-group";
import { SettingToggleList, SettingToggleRow } from "../components/setting-toggle-row";
import { UI_PANEL, UI_STACK, UI_TEXT } from "@/design-tokens";

export function PortalFlagsCard({
  flags,
  onChange,
  canEdit,
}: {
  flags: PortalFlags;
  onChange: (key: keyof PortalFlags, next: boolean) => void;
  canEdit: boolean;
}) {
  return (
    <SettingsGroup title="Portal visibility" description="Choose which details can be included in the pilgrim portal.">
      <SettingToggleList>
        {(Object.keys(PORTAL_FLAG_LABELS) as (keyof PortalFlags)[]).map(
          (key) => (
            <SettingToggleRow
              key={key}
              label={PORTAL_FLAG_LABELS[key]}
              checked={flags[key]}
              onCheckedChange={(next) => onChange(key, next)}
              disabled={!canEdit}
            />
          ),
        )}
      </SettingToggleList>

      <div className={`${UI_PANEL.summary} ${UI_STACK.field}`}>
        <span className={UI_TEXT.labelMuted}>Never exposed to the portal</span>
        <ul className={`${UI_STACK.xs} ${UI_TEXT.meta} list-disc pl-4`}>
          {PORTAL_FORBIDDEN_FIELDS.map((field) => (
            <li key={field}>{field}</li>
          ))}
        </ul>
      </div>
    </SettingsGroup>
  );
}
