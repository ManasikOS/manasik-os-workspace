"use client";

import { useTranslations } from "next-intl";
import { useDataLabel } from "@/lib/i18n/use-data-label";
import { TriangleAlert } from "lucide-react";

import { DatePicker } from "@/components/shared/date-time-picker";
import { DateRangePicker } from "@/components/shared/date-range-picker";
import { Checkbox } from "@/components/ui/checkbox";
import { InputGroupInput } from "@/components/ui/input-group";
import { Switch } from "@/components/ui/switch";
import { TONE_CLASS } from "@/lib/ui/tone";
import { cn } from "@/lib/utils";

import type { GroupSalesStatus } from "../../types";
import { SALES_STATUS_LABELS } from "../../utils";
import { Field, SelectMenu } from "./group-editor-fields";
import {
  COPY_LABELS,
  SALES_STATUSES,
  SEAT_HOLD_CHOICES,
  toIsoDate,
} from "./group-editor-model";
import type { GroupEditorForm } from "./use-group-editor-form";
import { Card } from "@/components/ui/card";
import { UI_ICON, UI_STACK, UI_TEXT } from "@/design-tokens";

interface StepDetailsProps {
  form: GroupEditorForm;
  /** Whether to show what is missing on the required fields. */
  showErrors: boolean;
}

/** Step 2: the handful of facts that are genuinely specific to this group. */
export default function StepDetails({ form, showErrors }: StepDetailsProps) {
  const td = useTranslations("groups");
  const say = useDataLabel();
  const { details, setDetail, selected, serverErrors } = form;

  const fieldError = (key: string, missing: boolean, message: string) =>
    serverErrors[key]?.[0] ?? (showErrors && missing ? message : undefined);

  const decisionDateError = fieldError(
    "minimumSizeDecisionDate",
    Boolean(details.minimumSizeDecisionDate && details.minimumSizeDecisionDate >= toIsoDate(details.departureDate)),
    "Decision date must be before the departure date.",
  );

  return (
    <div className={UI_STACK.page}>
      <section className={UI_STACK.card}>
        <div className="grid gap-4 @xl:grid-cols-2">
          <Field
            label={say("Group name")}
            required
            error={fieldError(
              "groupName",
              !details.groupName.trim(),
              "Enter a group name.",
            )}
            className="@xl:col-span-2"
          >
            <InputGroupInput
              value={details.groupName}
              onChange={(event) => setDetail("groupName", event.target.value)}
              placeholder={say("August Umrah Group 04")}
              aria-invalid={
                !details.groupName.trim() && showErrors ? true : undefined
              }
            />
          </Field>

          <Field label={say("Primary guide")} hint={say("Optional. Can be assigned later.")}>
            <InputGroupInput
              value={details.primaryGuideName}
              onChange={(event) =>
                setDetail("primaryGuideName", event.target.value)
              }
              placeholder="Imran R."
            />
          </Field>

          <Field label={say("Branch")} required error={serverErrors.branch?.[0]}>
            <SelectMenu
              value={details.branch}
              options={form.branchChoices.map((branch) => ({
                value: branch,
                label: branch,
              }))}
              onChange={(value) => setDetail("branch", value)}
            />
          </Field>

          <DateRangePicker
            label={say("Travel dates")}
            startLabel={say("Departure date")}
            endLabel={say("Return date")}
            required
            start={details.departureDate}
            end={details.returnDate}
            onChange={(departure, back) => {
              setDetail("departureDate", departure);
              setDetail("returnDate", back);
            }}
            summary={(days, nights) => td("duration", { days, nights })}
            shortSummary={(days, nights) => td("durationShort", { days, nights })}
            className="@xl:col-span-2"
          />

          {form.durationMismatch !== null && selected ? (
            <div
              role="status"
              className={cn(
                "flex items-start gap-2 rounded-sm px-2.5 py-2 text-xs @xl:col-span-2",
                TONE_CLASS.warning,
              )}
            >
              <TriangleAlert className={UI_ICON.lead} aria-hidden />
              <span>
                {td("mismatch", { span: form.durationMismatch ?? 0, name: selected.name, days: selected.durationDays })}
              </span>
            </div>
          ) : null}

          <Field
            label={say("Capacity")}
            required
            error={fieldError(
              "capacity",
              !details.capacity,
              "Enter the group's capacity.",
            )}
          >
            <InputGroupInput
              type="number"
              inputMode="numeric"
              min={1}
              value={details.capacity}
              onChange={(event) => setDetail("capacity", event.target.value)}
              className="tabular-nums"
              aria-invalid={!details.capacity && showErrors ? true : undefined}
            />
          </Field>

          <Field
            label={say("Minimum group size")}
            error={serverErrors.minimumGroupSize?.[0]}
          >
            <InputGroupInput
              type="number"
              inputMode="numeric"
              min={0}
              value={details.minimumGroupSize}
              onChange={(event) =>
                setDetail("minimumGroupSize", event.target.value)
              }
              className="tabular-nums"
            />
          </Field>

          <div className={UI_STACK.field}>
            <DatePicker
              label={say("Minimum-size decision date")}
              placeholder={say("Pick date")}
              value={details.minimumSizeDecisionDate}
              onChange={(date) => setDetail("minimumSizeDecisionDate", date)}
            />
            {decisionDateError ? (
              <span role="alert" className={UI_TEXT.errorCaption}>
                {say(decisionDateError)}
              </span>
            ) : (
              <span className={UI_TEXT.caption}>
                {say("Optional date for deciding if enough travellers have confirmed.")}
              </span>
            )}
          </div>

          <Field
            label={say("Sales status")}
            required
            error={serverErrors.salesStatus?.[0]}
          >
            <SelectMenu
              value={details.salesStatus}
              options={SALES_STATUSES.map((status) => ({
                value: status,
                label: SALES_STATUS_LABELS[status],
              }))}
              onChange={(value) =>
                setDetail("salesStatus", value as GroupSalesStatus)
              }
            />
          </Field>

          <Field label={say("Seat hold expiry")}>
            <SelectMenu
              value={String(details.seatHoldExpiryHours)}
              options={SEAT_HOLD_CHOICES.map((hours) => ({
                value: String(hours),
                label: td("hours", { count: hours }),
              }))}
              onChange={(value) =>
                setDetail("seatHoldExpiryHours", Number(value))
              }
            />
          </Field>

          <Field label={say("Primary operations owner")}>
            <InputGroupInput
              value={details.operationsOwnerName}
              onChange={(event) =>
                setDetail("operationsOwnerName", event.target.value)
              }
              placeholder="M. Rameez"
            />
          </Field>

          <Card
            variant="md-shadow"
            className="flex flex-row items-center justify-between gap-4 rounded-md border border-border/50 px-4 py-3 @xl:col-span-2"
          >
            <div>
              <p className="text-sm font-medium">{say("Waitlist enabled")}</p>
              <p className={UI_TEXT.meta}>
                {say("Accept waitlist requests once the group is full.")}
              </p>
            </div>
            <Switch
              checked={details.waitlistEnabled}
              onCheckedChange={(checked) =>
                setDetail("waitlistEnabled", checked)
              }
              aria-label={say("Waitlist enabled")}
            />
          </Card>
        </div>
      </section>

      <section className={`${UI_STACK.md} border-t border-border/50 pt-5`}>
        <div>
          <h3 className="text-base font-medium">
            {say("Copy from")}{" "}{selected?.name ?? say("the template")}
          </h3>
          <p className={`${UI_TEXT.meta} mt-0.5`}>
            {say("Copied values become this group's own. Later edits to the template will not change them.")}
          </p>
        </div>
        <div className="grid gap-2 @xl:grid-cols-2">
          {COPY_LABELS.map(({ key, label }) => (
            <label
              key={key}
              className="flex cursor-pointer items-center gap-2.5 text-sm"
            >
              <Checkbox
                checked={form.copyOptions[key]}
                onCheckedChange={(checked) =>
                  form.setCopyOptions((previous) => ({
                    ...previous,
                    [key]: checked === true,
                  }))
                }
              />
              {say(label)}
            </label>
          ))}
        </div>
      </section>
    </div>
  );
}
