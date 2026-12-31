"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { InputGroupInput, InputGroupTextarea } from "@/components/ui/input-group";
import { toast } from "@/components/ui/toast";
import { UI_ROW, UI_STACK } from "@/design-tokens";

import { parseAiBehaviour, type AiBehaviour } from "@/lib/validations/ai-behaviour";

import { CheckboxGroup } from "../settings/components/checkbox-group";
import { Field } from "../settings/components/field";
import { SettingToggleList, SettingToggleRow } from "../settings/components/setting-toggle-row";
import { SettingsGroup } from "../settings/components/settings-group";
import { saveAiSettings } from "./actions";
import { AiBehaviourFields } from "./ai-behaviour-fields";
import { RadioField } from "./radio-field";
import type { AiSettingsRow } from "./types";

const LANGUAGE_OPTIONS = [
  { value: "en", label: "English" },
  { value: "si", label: "Sinhala" },
  { value: "ta", label: "Tamil" },
];

const TONE_OPTIONS: { value: AiSettingsRow["tone"]; label: string }[] = [
  { value: "FRIENDLY_PROFESSIONAL", label: "Friendly & Professional" },
  { value: "FORMAL", label: "Formal" },
  { value: "CONCISE", label: "Concise" },
];

export function AiAgentForm({ settings, canEdit }: { settings: AiSettingsRow; canEdit: boolean }) {
  const [enabled, setEnabled] = useState(settings.enabled);
  const [agentName, setAgentName] = useState(settings.agent_name);
  const [personaInstructions, setPersonaInstructions] = useState(settings.persona_instructions);
  const [languages, setLanguages] = useState<string[]>(settings.languages);
  const [tone, setTone] = useState<AiSettingsRow["tone"]>(settings.tone);
  const [leadCaptureEnabled, setLeadCaptureEnabled] = useState(settings.lead_capture_enabled);
  const [bookingEnabled, setBookingEnabled] = useState(settings.booking_enabled);
  const [handoffEnabled, setHandoffEnabled] = useState(settings.handoff_enabled);
  const [behaviour, setBehaviour] = useState<AiBehaviour>(() => parseAiBehaviour(settings.behaviour));
  const [seatHoldHours, setSeatHoldHours] = useState(settings.seat_hold_hours);
  const [maxTurns, setMaxTurns] = useState(settings.max_turns_per_conversation);
  const [outOfHoursMessage, setOutOfHoursMessage] = useState(settings.out_of_hours_message);

  const [submitting, setSubmitting] = useState(false);

  const toggleLanguage = (value: string) => {
    setLanguages((prev) => (prev.includes(value) ? prev.filter((v) => v !== value) : [...prev, value]));
  };

  async function save() {
    setSubmitting(true);
    const result = await saveAiSettings({
      enabled,
      agentName,
      personaInstructions,
      languages,
      tone,
      leadCaptureEnabled,
      bookingEnabled,
      handoffEnabled,
      behaviour,
      seatHoldHours,
      maxTurnsPerConversation: maxTurns,
      outOfHoursMessage,
    });
    setSubmitting(false);

    if (!result.ok) {
      toast.add({ title: "Could not save Manasik Copilot settings", description: result.error });
      return;
    }
    toast.add({ title: "Manasik Copilot settings saved" });
  }

  return (
    <div className={UI_STACK.page}>
      <SettingsGroup title="Agent" description="Who the assistant is and whether it answers.">
        <SettingToggleList>
          <SettingToggleRow
            label="Agent status"
            description="When off, messages on every channel still arrive and are stored — the Inbox works as a plain shared inbox, they just aren't answered automatically. Messenger and Instagram also have their own switch under Settings → Integrations, off until you turn it on."
            checked={enabled}
            onCheckedChange={setEnabled}
            disabled={!canEdit}
          />
        </SettingToggleList>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Field label="Agent name">
            <InputGroupInput value={agentName} onChange={(e) => setAgentName(e.target.value)} disabled={!canEdit} />
          </Field>
          <RadioField
            label="Tone"
            layout="inline"
            value={tone}
            onChange={setTone}
            disabled={!canEdit}
            options={TONE_OPTIONS.map((option) => ({ value: option.value, title: option.label }))}
          />
        </div>
        <Field label="Persona instructions (optional)" hint="Added to every reply's system prompt.">
          <InputGroupTextarea
            value={personaInstructions}
            onChange={(e) => setPersonaInstructions(e.target.value)}
            disabled={!canEdit}
            rows={3}
            placeholder="e.g. Always mention we specialise in group Umrah packages for families."
          />
        </Field>
        <CheckboxGroup label="Languages" options={LANGUAGE_OPTIONS} selected={languages} onToggle={toggleLanguage} disabled={!canEdit} />
      </SettingsGroup>

      <AiBehaviourFields behaviour={behaviour} onChange={setBehaviour} canEdit={canEdit} />

      <SettingsGroup title="Capabilities and limits" description="What the assistant may do in a chat, and when it stops.">
        <SettingToggleList>
          <SettingToggleRow
            label="Lead capture"
            description="Create or update a lead from the conversation."
            checked={leadCaptureEnabled}
            onCheckedChange={setLeadCaptureEnabled}
            disabled={!canEdit}
          />
          <SettingToggleRow
            label="Booking"
            description={`Hold seats on a departure group (never confirms or takes payment).${leadCaptureEnabled ? "" : " Needs lead capture on."}`}
            checked={bookingEnabled}
            onCheckedChange={setBookingEnabled}
            disabled={!canEdit || !leadCaptureEnabled}
          />
          <SettingToggleRow
            label="Handoff"
            description="Transfer to a staff member when it should."
            checked={handoffEnabled}
            onCheckedChange={setHandoffEnabled}
            disabled={!canEdit}
          />
        </SettingToggleList>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Field label="Seat hold duration (hours)">
            <InputGroupInput type="number" min={1} value={seatHoldHours} onChange={(e) => setSeatHoldHours(Number(e.target.value) || 1)} disabled={!canEdit} />
          </Field>
          <Field label="Replies per conversation" hint="After this many assistant replies in one chat, the assistant hands the chat to staff.">
            <InputGroupInput type="number" min={1} value={maxTurns} onChange={(e) => setMaxTurns(Number(e.target.value) || 1)} disabled={!canEdit} />
          </Field>
        </div>
        <Field label="Out-of-hours message (optional)">
          <InputGroupTextarea value={outOfHoursMessage} onChange={(e) => setOutOfHoursMessage(e.target.value)} disabled={!canEdit} rows={2} />
        </Field>
      </SettingsGroup>

      {canEdit && (
        <div className={UI_ROW.footer}>
          <Button size="sm" onClick={save} disabled={submitting}>
            {submitting ? "Saving…" : "Save agent settings"}
          </Button>
        </div>
      )}
    </div>
  );
}
