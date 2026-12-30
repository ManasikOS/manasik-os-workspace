"use client";

import React from "react";
import { Plus } from "lucide-react";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { PACKAGE_LIMITS } from "@/lib/validations/packages";
import { PackageFormData, GroupReadinessRequirement } from "../types";
import type { PackageFieldErrors } from "../schemas";
import { Field, parseCount, RowActions, SelectField, TextField, useListEditor } from "./shared";
import { UI_ROW, UI_STACK, UI_TEXT } from "@/design-tokens";

interface StepGroupDefaultsProps {
  formData: PackageFormData;
  setFormData: React.Dispatch<React.SetStateAction<PackageFormData>>;
  /** Messages for this step's fields; only passed once the step has been visited and left. */
  fieldErrors?: PackageFieldErrors | null;
}

const ROLES = ["Operations", "Visa", "Finance", "Guide", "Admin"] as const;
const TIMINGS = [
  "Before Booking",
  "Before Visa Submission",
  "21 days before departure",
  "14 days before departure",
  "7 days before departure",
  "5 days before departure",
  "3 days before departure",
];

export const StepGroupDefaults: React.FC<StepGroupDefaultsProps> = ({
  formData,
  setFormData,
  fieldErrors = null,
}) => {
  const updateField = <K extends keyof PackageFormData>(
    field: K,
    value: PackageFormData[K],
  ) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  const checklist = useListEditor("groupReadinessChecklist", setFormData);
  const updateReadinessReq = checklist.update;

  const addReadinessReq = () =>
    checklist.add({
      id: `gr-${crypto.randomUUID()}`,
      label: `Requirement ${formData.groupReadinessChecklist.length + 1}`,
      required: true,
      responsibleRole: "Operations",
      dueTiming: "7 days before departure",
    } satisfies GroupReadinessRequirement);

  const taskCount = formData.groupReadinessChecklist.length;
  const capacityError = fieldErrors?.defaultGroupCapacity?.[0];
  const checklistError = fieldErrors?.groupReadinessChecklist?.[0];

  return (
    <div className={UI_STACK.page}>
      {/* GROUP 1: default group settings */}
      <section className={`${UI_STACK.card} border-t border-border/50 pt-5 first:border-t-0 first:pt-0`}>
        <CardHeader>
          <CardTitle>Default group settings</CardTitle>
          <CardDescription>
            Starting values for every Departure Group created from this package.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 gap-4 @lg:grid-cols-2 @3xl:grid-cols-4">
            <Field error={capacityError} hint="Pilgrims per group">
              <TextField
                label="Capacity"
                required
                type="number"
                min={1}
                max={PACKAGE_LIMITS.maxCount}
                value={formData.defaultGroupCapacity}
                aria-invalid={capacityError ? true : undefined}
                onChange={(e) =>
                  updateField("defaultGroupCapacity", parseCount(e.target.value))
                }
                className="text-xs font-semibold"
              />
            </Field>

            <Field hint="Min required to operate">
              <TextField
                label="Min Group Size"
                type="number"
                min={1}
                max={PACKAGE_LIMITS.maxCount}
                value={formData.minGroupSize}
                onChange={(e) =>
                  updateField("minGroupSize", parseCount(e.target.value))
                }
                className="text-xs"
              />
            </Field>

            <Field hint="Initial state upon creation">
              <TextField
                label="Default Status"
                readOnly
                value={formData.defaultGroupStatus}
                className="cursor-not-allowed bg-muted/40 text-xs font-semibold text-primary"
              />
            </Field>

            <Field hint={`1 Guide per ${formData.suggestedGuideRatio} pilgrims`}>
              <TextField
                label="Guide Ratio"
                type="number"
                min={0}
                max={PACKAGE_LIMITS.maxCount}
                value={formData.suggestedGuideRatio}
                onChange={(e) =>
                  updateField("suggestedGuideRatio", parseCount(e.target.value))
                }
                className="text-xs"
              />
            </Field>
          </div>
        </CardContent>
      </section>

      {/* GROUP 2: departure group readiness checklist template */}
      <section className={`${UI_STACK.card} border-t border-border/50 pt-5 first:border-t-0 first:pt-0`}>
        <CardHeader>
          <CardTitle>Departure group readiness checklist</CardTitle>
          <CardDescription>
            These requirements are copied to each Departure Group and become its
            live readiness checklist.
          </CardDescription>
          <CardAction>
            <Button
              type="button"
              variant="outline_without_border"
              size="sm"
              onClick={addReadinessReq}
              disabled={taskCount >= PACKAGE_LIMITS.readinessItems}
            >
              <Plus /> Add Readiness Requirement
            </Button>
          </CardAction>
        </CardHeader>

        <CardContent className={UI_STACK.md}>
          {formData.groupReadinessChecklist.map((gr, idx) => (
            <Card variant="md-shadow" key={gr.id} className="gap-4 p-4">
              <CardHeader>
                <CardTitle className="text-sm">
                  {gr.label || `Task ${idx + 1}`}
                </CardTitle>
                <CardDescription className="text-xs">
                  Task {idx + 1} of {taskCount}
                </CardDescription>
                <CardAction className="flex items-center gap-0.5">
                  <RowActions
                    noun="task"
                    number={idx + 1}
                    index={idx}
                    count={taskCount}
                    onMove={checklist.move}
                    onRemove={checklist.remove}
                    keepOne
                  />
                </CardAction>
              </CardHeader>

              <CardContent className={UI_STACK.card}>
                <div className="grid grid-cols-1 gap-3 @xl:grid-cols-4">
                  <div className="@xl:col-span-2">
                    <TextField
                      label="Requirement Label"
                      required
                      maxLength={PACKAGE_LIMITS.title}
                      value={gr.label}
                      onChange={(e) =>
                        updateReadinessReq(idx, { label: e.target.value })
                      }
                      className="font-medium"
                    />
                  </div>

                  <SelectField
                    label="Responsible Role"
                    value={gr.responsibleRole}
                    options={ROLES}
                    onSelect={(r) =>
                      updateReadinessReq(idx, { responsibleRole: r })
                    }
                  />
                  <SelectField
                    label="Due Timing"
                    value={gr.dueTiming}
                    options={TIMINGS}
                    onSelect={(t) => updateReadinessReq(idx, { dueTiming: t })}
                  />
                </div>

                <label className={`${UI_ROW.default} text-xs text-muted-foreground`}>
                  <Switch
                    checked={gr.required}
                    onCheckedChange={(chk) =>
                      updateReadinessReq(idx, { required: chk })
                    }
                  />
                  Mandatory for Group Readiness
                </label>
              </CardContent>
            </Card>
          ))}

          {checklistError ? (
            <p className={UI_TEXT.error}>{checklistError}</p>
          ) : null}
        </CardContent>
      </section>
    </div>
  );
};

export default StepGroupDefaults;
