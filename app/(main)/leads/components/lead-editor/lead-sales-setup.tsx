"use client";

import { useDataLabel } from "@/lib/i18n/use-data-label";
import { Field, SelectMenu } from "@/components/shared/form-field";
import { InputGroupInput } from "@/components/ui/input-group";
import type { StaffRow } from "@/lib/types/leads";
import { TONE_CLASS } from "@/lib/ui/tone";

import type { LeadSource, LeadStage, LeadTemperature } from "../../types";
import {
  ACTIVE_STAGE_ORDER,
  SOURCE_LABELS,
  STAGE_LABELS,
  TEMPERATURE_LABELS,
  TEMPERATURE_TONES,
} from "../../utils";
import { SegmentedControl } from "./segmented-control";

interface LeadSalesSetupProps {
  /** Who a lead can be assigned to. */
  staffOptions: StaffRow[];
  source: LeadSource;
  onSourceChange: (value: LeadSource) => void;
  campaignReference: string;
  onCampaignReferenceChange: (value: string) => void;
  referralName: string;
  onReferralNameChange: (value: string) => void;
  assignedToId: string;
  onAssignedToChange: (value: string) => void;
  stage: LeadStage;
  onStageChange: (value: LeadStage) => void;
  temperature: LeadTemperature;
  onTemperatureChange: (value: LeadTemperature) => void;
}

/**
 * Stages a brand-new lead may be created in. Booked, Converted and Lost are
 * outcomes, not starting points — a lead cannot be created already lost.
 */
const CREATABLE_STAGES = ACTIVE_STAGE_ORDER.filter(
  (stage) => stage !== "BOOKED",
);

export default function LeadSalesSetup({
  staffOptions,
  source,
  onSourceChange,
  campaignReference,
  onCampaignReferenceChange,
  referralName,
  onReferralNameChange,
  assignedToId,
  onAssignedToChange,
  stage,
  onStageChange,
  temperature,
  onTemperatureChange,
}: LeadSalesSetupProps) {
  const say = useDataLabel();
  return (
    <div className="grid gap-4 @lg:grid-cols-2">
      <Field label={say("Lead source")} required>
        <SelectMenu
          label={say("Lead source")}
          value={source}
          options={Object.entries(SOURCE_LABELS).map(([value, label]) => ({ value, label }))}
          onChange={(value) => onSourceChange(value as LeadSource)}
        />
      </Field>

      {source === "REFERRAL" && (
        <Field label={say("Referred by (pilgrim / agent)")}>
          <InputGroupInput
            id="lead-referral"
            aria-label={say("Referred by")}
            placeholder="e.g. Al-Haj Abdul Rahman (LD-2026-0003)"
            value={referralName}
            onChange={(event) => onReferralNameChange(event.target.value)}
          />
        </Field>
      )}

      <Field label={say("Campaign / reference")}>
        <InputGroupInput
          id="lead-campaign"
          aria-label={say("Campaign or reference")}
          placeholder="e.g. Ramadan 2027 FB Ads"
          value={campaignReference}
          onChange={(event) => onCampaignReferenceChange(event.target.value)}
        />
      </Field>

      <Field label={say("Assigned owner")} required>
        <SelectMenu
          label={say("Assigned owner")}
          value={assignedToId}
          options={staffOptions.map((staff) => ({ value: staff.id, label: staff.name }))}
          onChange={onAssignedToChange}
        />
      </Field>

      <Field label={say("Pipeline stage")}>
        <SelectMenu
          label={say("Pipeline stage")}
          value={stage}
          options={CREATABLE_STAGES.map((value) => ({ value, label: STAGE_LABELS[value] }))}
          onChange={(value) => onStageChange(value as LeadStage)}
        />
      </Field>

      <div className="@lg:col-span-2">
        <SegmentedControl
          label={say("Lead temperature")}
          value={temperature}
          options={(["HOT", "WARM", "COLD"] as LeadTemperature[]).map((value) => ({
            value,
            label: TEMPERATURE_LABELS[value],
            activeClass: TONE_CLASS[TEMPERATURE_TONES[value]],
          }))}
          onChange={onTemperatureChange}
        />
      </div>
    </div>
  );
}
