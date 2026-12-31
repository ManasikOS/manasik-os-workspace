"use client";

import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { InputGroup, InputGroupAddon, InputGroupInput, InputGroupText } from "@/components/ui/input-group";
import { toast } from "@/components/ui/toast";
import { COORDINATOR_ROLES, DEFAULT_ROUTING_POLICY, type CoordinatorRole, type LoadBalanceMode, type RoutingPolicy, type RoutingTopic } from "@/lib/inbox/routing/policy";

import { SelectDropdown } from "../components/select-dropdown";
import { SettingToggleList, SettingToggleRow } from "../components/setting-toggle-row";
import { saveInboxRoutingPolicyAction } from "./inbox-routing-actions";
import { UI_ROW, UI_TEXT } from "@/design-tokens";
import { SettingsError } from "../components/settings-error";
import { SettingsGroup } from "../components/settings-group";

const ROLE_LABELS: Record<CoordinatorRole, string> = { ADMIN: "Admin", MARKETING: "Sales", OPERATIONS: "Operations", FINANCE: "Finance", VISA: "Visa" };
const TOPIC_LABELS: Record<RoutingTopic, string> = { GROUP: "Group enquiries", VISA_ISSUES: "Visa questions", DOCUMENTS: "Document questions" };
const LOAD_BALANCE_OPTIONS = [
  { value: "LEAST_LOADED", label: "To whoever has the least waiting" },
  { value: "ROUND_ROBIN", label: "In turn, one after another" },
];
const COORDINATOR_OPTIONS = COORDINATOR_ROLES.map((role) => ({
  value: role,
  label: `${ROLE_LABELS[role]} team`,
}));

/**
 * Who a new conversation goes to — MI3.5. Off until it is saved once: an agency that never saves keeps today's behaviour
 * (the AI handoff assigns the default owner and nothing else assigns automatically). The order never changes: the customer's
 * existing owner first, then the team for the topic, then whoever has the least waiting, then the default owner. Nobody who is
 * off shift, deactivated or outside their access dates is ever picked; the conversation waits, unassigned, with its clock running.
 */
export function InboxRoutingForm({ policy, canEdit }: { policy: RoutingPolicy | null; canEdit: boolean }) {
  const initial = policy ?? DEFAULT_ROUTING_POLICY;
  const [sticky, setSticky] = useState(initial.stickyEnabled);
  const [respectShifts, setRespectShifts] = useState(initial.respectShifts);
  const [threshold, setThreshold] = useState(String(initial.groupThreshold));
  const [mode, setMode] = useState<LoadBalanceMode>(initial.loadBalanceMode);
  const [roles, setRoles] = useState(initial.coordinatorRoles);
  const [error, setError] = useState<string | null>(null);
  const [pending, startSaving] = useTransition();

  function save() {
    if (!/^\d+$/.test(threshold.trim())) {
      setError("Enter the group size as a whole number.");
      return;
    }
    setError(null);
    startSaving(async () => {
      const result = await saveInboxRoutingPolicyAction({ stickyEnabled: sticky, groupThreshold: Number(threshold), loadBalanceMode: mode, respectShifts, coordinatorRoles: roles });
      if (!result.ok) {
        setError(result.error ?? "The settings were not saved.");
        return;
      }
      toast.add({ title: "Assignment settings saved", description: "New conversations are now assigned automatically." });
    });
  }

  return (
    <SettingsGroup
      title="Automatic assignment"
      description="Decide who a new conversation goes to. Until you save these settings, nothing is assigned automatically."
    >
      <p className={UI_TEXT.meta}>
        {policy ? "Automatic assignment is on." : "Automatic assignment is off. Saving turns it on."}
      </p>
      <SettingToggleList>
      <SettingToggleRow
        label="Keep a customer with their owner"
        description="If the customer's lead already has an owner who is available, the conversation goes to them first."
        checked={sticky}
        onCheckedChange={setSticky}
        disabled={!canEdit || pending}
      />
      <SettingToggleRow
        label="Only assign during working hours"
        description="Nobody is picked while the office is closed. The conversation waits, unassigned, and its reply clock keeps running."
        checked={respectShifts}
        onCheckedChange={setRespectShifts}
        disabled={!canEdit || pending}
      />
      </SettingToggleList>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <InputGroup>
          <InputGroupAddon align="block-start">
            <InputGroupText>Counts as a group from (people)</InputGroupText>
          </InputGroupAddon>
          <InputGroupInput inputMode="numeric" value={threshold} disabled={!canEdit || pending} onChange={(event) => setThreshold(event.target.value)} />
        </InputGroup>
        <SelectDropdown
          label="Sharing new conversations"
          value={mode}
          options={LOAD_BALANCE_OPTIONS}
          disabled={!canEdit || pending}
          onChange={(value) => setMode(value as LoadBalanceMode)}
        />
        {(Object.keys(TOPIC_LABELS) as RoutingTopic[]).map((topic) => (
          <SelectDropdown
            key={topic}
            label={`${TOPIC_LABELS[topic]} go to`}
            value={roles[topic]}
            options={COORDINATOR_OPTIONS}
            disabled={!canEdit || pending}
            onChange={(value) => setRoles((current) => ({ ...current, [topic]: value as CoordinatorRole }))}
          />
        ))}
      </div>
      <SettingsError>{error}</SettingsError>
      {canEdit && (
        <div className={UI_ROW.footer}>
          <Button size="sm" onClick={save} disabled={pending}>
            {pending ? "Saving…" : "Save assignment settings"}
          </Button>
        </div>
      )}
    </SettingsGroup>
  );
}
