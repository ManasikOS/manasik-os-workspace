import { SettingsGroup } from "../components/settings-group";

/**
 * Disabled by design in V1 — an importer without a dry-run preview and a
 * partial-failure report is how a CRM ends up with 400 duplicate pilgrims.
 * Scheduled as its own phase (Phase 10b). See F7.
 */
export function ImportCard() {
  return (
    <SettingsGroup title="Import data" description="Data imports are currently unavailable." />
  );
}
