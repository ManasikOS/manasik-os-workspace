"use client";

import { useDataLabel } from "@/lib/i18n/use-data-label";
import { DateTimePicker } from "@/components/shared/date-time-picker";
import { Field, SelectMenu } from "@/components/shared/form-field";
import { InputGroupTextarea } from "@/components/ui/input-group";
import type { StaffRow } from "@/lib/types/leads";
import { UI_STACK, UI_TEXT } from "@/design-tokens";

import type { FollowUpType } from "../../types";
import { FOLLOW_UP_TYPE_LABELS } from "../../utils";

interface LeadNextActionProps {
  /** Who a follow-up task can be given to. */
  staffOptions: StaffRow[];
  nextFollowUpAt: string;
  onNextFollowUpAtChange: (value: string) => void;
  followUpType: FollowUpType;
  onFollowUpTypeChange: (value: FollowUpType) => void;
  followUpOwnerId: string;
  onFollowUpOwnerChange: (value: string) => void;
  notes: string;
  onNotesChange: (value: string) => void;
  errors: Record<string, string>;
}

export default function LeadNextAction({
  staffOptions,
  nextFollowUpAt,
  onNextFollowUpAtChange,
  followUpType,
  onFollowUpTypeChange,
  followUpOwnerId,
  onFollowUpOwnerChange,
  notes,
  onNotesChange,
  errors,
}: LeadNextActionProps) {
  const say = useDataLabel();
  return (
    // Every new lead needs a next follow-up: the server rejects a lead without one.
    <div className="grid gap-4 @lg:grid-cols-2">
      <div className={UI_STACK.field}>
        <DateTimePicker
          label={say("Next follow-up")}
          required
          invalid={Boolean(errors.nextFollowUpAt)}
          value={nextFollowUpAt}
          onChange={onNextFollowUpAtChange}
        />
        {errors.nextFollowUpAt && (
          <span role="alert" className={UI_TEXT.errorCaption}>
            {say(errors.nextFollowUpAt)}
          </span>
        )}
      </div>

      <Field label={say("Follow-up type")}>
        <SelectMenu
          label={say("Follow-up type")}
          value={followUpType}
          options={Object.entries(FOLLOW_UP_TYPE_LABELS).map(([value, label]) => ({
            value,
            label,
          }))}
          onChange={(value) => onFollowUpTypeChange(value as FollowUpType)}
        />
      </Field>

      <Field label={say("Follow-up task owner")} className="@lg:col-span-2">
        <SelectMenu
          label={say("Follow-up task owner")}
          value={followUpOwnerId}
          options={staffOptions.map((staff) => ({ value: staff.id, label: staff.name }))}
          onChange={onFollowUpOwnerChange}
        />
      </Field>

      <Field label={say("Initial enquiry / internal notes")} className="@lg:col-span-2">
        <InputGroupTextarea
          id="lead-notes"
          aria-label={say("Initial enquiry or internal notes")}
          rows={4}
          placeholder={say("e.g. Travelling with spouse; asks about instalment plans; prefers a 14-day package.")}
          value={notes}
          onChange={(event) => onNotesChange(event.target.value)}
          className="min-h-24 p-2.5"
        />
      </Field>
    </div>
  );
}
