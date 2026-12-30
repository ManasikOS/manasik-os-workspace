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
import { Checkbox } from "@/components/ui/checkbox";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { PACKAGE_LIMITS } from "@/lib/validations/packages";
import { PackageFormData, DocumentRequirement } from "../types";
import type { PackageFieldErrors } from "../schemas";
import { RowActions, SelectField, TextField, useListEditor } from "./shared";

interface StepTravellerRequirementsProps {
  formData: PackageFormData;
  setFormData: React.Dispatch<React.SetStateAction<PackageFormData>>;
  /** Messages for this step's fields; only passed once the step has been visited and left. */
  fieldErrors?: PackageFieldErrors | null;
}

const CATEGORIES = [
  "Passport",
  "Identity",
  "Visa",
  "Medical",
  "Finance",
  "Travel",
  "Other",
] as const;
const STAGES = [
  "On Booking",
  "Before Visa Submission",
  "Before Final Payment",
  "Before Departure",
] as const;

const SEAT_RULES = [
  "Deposit must be received before a group seat is reserved",
  "Staff may hold seat before payment",
  "Full payment required before visa process",
  "Custom rule",
];

const COMM_TEMPLATES = [
  "On Booking Confirmation",
  "Missing Document Reminder",
  "Payment Due Reminder",
  "7-Day Pre-Departure Briefing",
  "Guide & Emergency Contact Message",
];

export const StepTravellerRequirements: React.FC<
  StepTravellerRequirementsProps
> = ({ formData, setFormData, fieldErrors = null }) => {
  const updateField = <K extends keyof PackageFormData>(
    field: K,
    value: PackageFormData[K],
  ) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  const docs = useListEditor("documentRequirements", setFormData);
  const updateDocReq = docs.update;

  const addDocReq = () =>
    docs.add({
      id: `doc-${crypto.randomUUID()}`,
      name: `Requirement ${formData.documentRequirements.length + 1}`,
      category: "Passport",
      required: true,
      requiredByStage: "Before Visa Submission",
      verifiedByRole: "Operations",
      visibleInPortal: true,
    } satisfies DocumentRequirement);

  const toggleCommTemplate = (tpl: string) => {
    if (formData.selectedCommunicationTemplates.includes(tpl)) {
      updateField(
        "selectedCommunicationTemplates",
        formData.selectedCommunicationTemplates.filter((t) => t !== tpl),
      );
    } else {
      updateField("selectedCommunicationTemplates", [
        ...formData.selectedCommunicationTemplates,
        tpl,
      ]);
    }
  };

  const docCount = formData.documentRequirements.length;
  const docListError = fieldErrors?.documentRequirements?.[0];
  const seatRuleError = fieldErrors?.seatReservationRule?.[0];

  return (
    <div className="flex flex-col gap-5">
      {/* GROUP 1: document requirements */}
      <section className="flex flex-col gap-4 border-t border-border/50 pt-5 first:border-t-0 first:pt-0">
        <CardHeader>
          <CardTitle>Document requirements</CardTitle>
          <CardDescription>
            Documents each traveller must provide, and by when.
          </CardDescription>
          <CardAction>
            <Button
              type="button"
              variant="outline_without_border"
              size="sm"
              onClick={addDocReq}
              disabled={docCount >= PACKAGE_LIMITS.documentRequirements}
            >
              <Plus /> Add Requirement
            </Button>
          </CardAction>
        </CardHeader>

        <CardContent className="flex flex-col gap-3">
          {formData.documentRequirements.map((doc, idx) => (
            <Card variant="md-shadow" key={doc.id} className="gap-4 p-4">
              <CardHeader>
                <CardTitle className="text-sm">
                  {doc.name || `Requirement ${idx + 1}`}
                </CardTitle>
                <CardDescription className="text-xs">
                  Requirement {idx + 1} of {docCount}
                </CardDescription>
                <CardAction className="flex items-center gap-0.5">
                  <RowActions
                    noun="requirement"
                    number={idx + 1}
                    index={idx}
                    count={docCount}
                    onMove={docs.move}
                    onRemove={docs.remove}
                    keepOne
                  />
                </CardAction>
              </CardHeader>

              <CardContent className="flex flex-col gap-4">
                <TextField
                  label="Requirement Name"
                  required
                  maxLength={PACKAGE_LIMITS.title}
                  value={doc.name}
                  onChange={(e) => updateDocReq(idx, { name: e.target.value })}
                  className="text-xs font-medium"
                />

                <div className="grid grid-cols-1 gap-3 @lg:grid-cols-2">
                  <SelectField
                    label="Required By Stage"
                    value={doc.requiredByStage}
                    options={STAGES}
                    onSelect={(s) => updateDocReq(idx, { requiredByStage: s })}
                  />
                  <SelectField
                    label="Category"
                    value={doc.category}
                    options={CATEGORIES}
                    onSelect={(c) => updateDocReq(idx, { category: c })}
                  />
                </div>

                <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-muted-foreground">
                  <label className="flex items-center gap-2">
                    <Switch
                      checked={doc.required}
                      onCheckedChange={(chk) =>
                        updateDocReq(idx, { required: chk })
                      }
                    />
                    Mandatory
                  </label>

                  <label className="flex items-center gap-2">
                    <Switch
                      checked={doc.visibleInPortal}
                      onCheckedChange={(chk) =>
                        updateDocReq(idx, { visibleInPortal: chk })
                      }
                    />
                    Visible in Pilgrim Portal
                  </label>
                </div>
              </CardContent>
            </Card>
          ))}

          {docListError ? (
            <p className="text-xs text-destructive">{docListError}</p>
          ) : null}
        </CardContent>
      </section>

      {/* GROUP 2: seat reservation rule */}
      <section className="flex flex-col gap-4 border-t border-border/50 pt-5 first:border-t-0 first:pt-0">
        <CardHeader>
          <CardTitle>
            Seat reservation rule <span className="text-destructive">*</span>
          </CardTitle>
          <CardDescription>
            When a customer&apos;s seat on a Departure Group is secured.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-2">
          <RadioGroup
            aria-label="Seat reservation rule"
            value={formData.seatReservationRule}
            onValueChange={(value) =>
              updateField("seatReservationRule", String(value))
            }
          >
            {SEAT_RULES.map((rule) => (
              <Card
                key={rule}
                size="sm"
                variant="md-shadow"
                className="rounded-sm bg-card/40 p-0 hover:bg-card has-data-checked:border-primary/50 has-data-checked:bg-primary/10"
              >
                <label className="flex w-full cursor-pointer items-center gap-3 px-3 py-3 text-sm">
                  <RadioGroupItem value={rule} />
                  <span>{rule}</span>
                </label>
              </Card>
            ))}
          </RadioGroup>
          {seatRuleError ? (
            <p className="text-xs text-destructive">{seatRuleError}</p>
          ) : null}
        </CardContent>
      </section>

      {/* GROUP 3: communication templates */}
      <section className="flex flex-col gap-4 border-t border-border/50 pt-5 first:border-t-0 first:pt-0">
        <CardHeader>
          <CardTitle>Automated communication templates</CardTitle>
          <CardDescription>
            Messages sent automatically to travellers on this package.{" "}
            {formData.selectedCommunicationTemplates.length} selected.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-2">
          {COMM_TEMPLATES.map((tpl) => {
            const isChecked =
              formData.selectedCommunicationTemplates.includes(tpl);
            return (
              <Card
                key={tpl}
                size="sm"
                variant="md-shadow"
                className={
                  isChecked
                    ? "rounded-sm bg-primary/10 p-0"
                    : "rounded-sm bg-card/40 p-0 hover:bg-card"
                }
              >
                <label className="flex w-full cursor-pointer items-center gap-3 px-3 py-3 text-sm">
                  <Checkbox
                    checked={isChecked}
                    onCheckedChange={() => toggleCommTemplate(tpl)}
                  />
                  <span>{tpl}</span>
                </label>
              </Card>
            );
          })}
        </CardContent>
      </section>
    </div>
  );
};

export default StepTravellerRequirements;
