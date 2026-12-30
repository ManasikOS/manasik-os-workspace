import {
  PORTAL_FLAG_LABELS,
  PORTAL_FORBIDDEN_FIELDS,
} from "@/lib/data/settings/settings-copy";
import type { PortalFlags } from "@/lib/types/settings";

import { SettingsGroup } from "../components/settings-group";
import { SettingToggleRow } from "../components/setting-toggle-row";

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

      <div className="flex flex-col gap-1">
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
      </div>

      <div className="mt-2">
        <span className="text-xs font-medium text-muted-foreground">
          Never exposed to the portal
        </span>
        <ul className="mt-1.5 flex flex-col gap-1 text-xs text-muted-foreground">
          {PORTAL_FORBIDDEN_FIELDS.map((field) => (
            <li key={field}>· {field}</li>
          ))}
        </ul>
      </div>
    </SettingsGroup>
  );
}
