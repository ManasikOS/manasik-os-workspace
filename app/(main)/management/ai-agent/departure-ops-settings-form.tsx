"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { InputGroupInput } from "@/components/ui/input-group";
import { toast } from "@/components/ui/toast";
import { STAFF_ROLES } from "@/lib/access/departure-groups-access";

import { saveDepartureOpsSettings } from "./actions";
import type { DepartureOpsSettingsRow } from "./types";
import { UI_ROW } from "@/design-tokens";
import { CheckboxGroup } from "../settings/components/checkbox-group";
import { Field } from "../settings/components/field";
import { SettingToggleList, SettingToggleRow } from "../settings/components/setting-toggle-row";
import { SettingsGroup } from "../settings/components/settings-group";
import { RadioField } from "./radio-field";

const MODE_OPTIONS: { value: DepartureOpsSettingsRow["departure_ops_mode"]; label: string; description: string }[] = [
  { value: "OFF", label: "Off", description: "The agent never runs." },
  { value: "SHADOW", label: "Shadow", description: "Reviews and saves a preview only. No tasks, readiness changes, findings or approvals are written." },
  { value: "PROPOSE", label: "Propose", description: "Internal tasks/findings write automatically; anything external is a proposal." },
  { value: "ACTIVE", label: "Active", description: "Same as Propose — nothing external ever writes without approval (D4)." },
];

export function DepartureOpsSettingsForm({ settings, canEdit }: { settings: DepartureOpsSettingsRow; canEdit: boolean }) {
  const [enabled, setEnabled] = useState(settings.departure_ops_enabled);
  const [mode, setMode] = useState(settings.departure_ops_mode);
  const [maxProposals, setMaxProposals] = useState(settings.departure_ops_max_proposals_per_run);
  const [maxTasks, setMaxTasks] = useState(settings.departure_ops_max_tasks_per_run);
  const [highRiskRoles, setHighRiskRoles] = useState<string[]>(settings.departure_ops_high_risk_roles);
  const [cooldownDays, setCooldownDays] = useState(settings.departure_ops_rejection_cooldown_days);
  const [submitting, setSubmitting] = useState(false);

  const toggleRole = (role: string) => {
    setHighRiskRoles((prev) => (prev.includes(role) ? prev.filter((r) => r !== role) : [...prev, role]));
  };

  async function save() {
    setSubmitting(true);
    const result = await saveDepartureOpsSettings({
      enabled,
      mode,
      maxProposalsPerRun: maxProposals,
      maxTasksPerRun: maxTasks,
      highRiskRoles,
      rejectionCooldownDays: cooldownDays,
    });
    setSubmitting(false);

    if (!result.ok) {
      toast.add({ title: "Could not save Departure Operations settings", description: result.error });
      return;
    }
    toast.add({ title: "Departure Operations settings saved" });
  }

  return (
    <SettingsGroup
      title="Manasik Copilot — Departure Operations"
      description="Reviews every active departure group on a schedule — internal tasks and findings write automatically; anything a supplier, traveller or regulator would learn about always waits for a human to approve it first, regardless of mode."
    >
      <SettingToggleList>
        <SettingToggleRow label="Run departure reviews" checked={enabled} onCheckedChange={setEnabled} disabled={!canEdit} />
      </SettingToggleList>

      <RadioField
        label="Mode"
        layout="cards"
        value={mode}
        onChange={setMode}
        disabled={!canEdit}
        options={MODE_OPTIONS.map((option) => ({ value: option.value, title: option.label, hint: option.description }))}
      />

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <Field label="Max proposals per review">
          <InputGroupInput type="number" min={1} value={maxProposals} onChange={(e) => setMaxProposals(Number(e.target.value) || 1)} disabled={!canEdit} />
        </Field>
        <Field label="Max tasks per review">
          <InputGroupInput type="number" min={1} value={maxTasks} onChange={(e) => setMaxTasks(Number(e.target.value) || 1)} disabled={!canEdit} />
        </Field>
        <Field label="Rejection cooldown (days)">
          <InputGroupInput type="number" min={1} value={cooldownDays} onChange={(e) => setCooldownDays(Number(e.target.value) || 1)} disabled={!canEdit} />
        </Field>
      </div>

      <CheckboxGroup
        label="Roles that may approve a HIGH-risk proposal (at least one)"
        options={STAFF_ROLES.map((role) => ({ value: role, label: role }))}
        selected={highRiskRoles}
        onToggle={toggleRole}
        disabled={!canEdit}
      />

      {canEdit && (
        <div className={UI_ROW.footer}>
          <Button size="sm" onClick={save} disabled={submitting}>
            {submitting ? "Saving…" : "Save operations settings"}
          </Button>
        </div>
      )}
    </SettingsGroup>
  );
}
