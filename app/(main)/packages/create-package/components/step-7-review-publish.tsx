"use client";

import React from "react";
import {
  CheckCircle2,
  AlertTriangle,
  Edit2,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { PackageFormData } from "../types";
import { crossFieldIssues } from "../schemas";
import InputFormHeader from "@/components/ui/input-form-header";
import { cn } from "@/lib/utils";
import {
  TONE_STAT_CARD,
  TONE_TEXT,
  type Tone,
} from "@/lib/ui/tone";
import SectionHeading from "@/components/shared/section-heading";

const WARNING_TONE: Record<"warning" | "check", Tone> = {
  warning: "warning",
  check: "success",
};

interface StepReviewPublishProps {
  formData: PackageFormData;
  onGoToStep: (stepIndex: number) => void;
}

export const StepReviewPublish: React.FC<StepReviewPublishProps> = ({
  formData,
  onGoToStep,
}) => {
  // Rules that compare fields from different steps. Each step can be complete on its own while one of these still stops publishing.
  const blockingIssues = crossFieldIssues(formData);

  // Warnings / Validations Checklist Generator
  const warnings: { type: "warning" | "check"; text: string }[] = [];

  if (formData.itinerary.length < formData.days) {
    warnings.push({
      type: "warning",
      text: `${formData.days - formData.itinerary.length} of ${formData.days} itinerary days are not configured yet.`,
    });
  } else {
    warnings.push({
      type: "check",
      text: `All ${formData.days} itinerary days are configured.`,
    });
  }

  warnings.push({
    type: "check",
    text: "Flight routing and room-occupancy pricing are set per Departure Group, not here.",
  });

  if (
    !formData.makkahExactHotelGuarantee ||
    !formData.madinahExactHotelGuarantee
  ) {
    warnings.push({
      type: "warning",
      text: "Exact hotels will be confirmed per Departure Group (standard quality promised).",
    });
  }

  if (formData.paymentMilestones.length <= 1) {
    warnings.push({
      type: "warning",
      text: "Only 1 payment milestone configured.",
    });
  } else {
    warnings.push({
      type: "check",
      text: `${formData.paymentMilestones.length} payment milestones configured in payment schedule.`,
    });
  }

  warnings.push({
    type: "check",
    text: `${formData.documentRequirements.length} required document verification templates configured.`,
  });

  warnings.push({
    type: "check",
    text: `${formData.transportRequirements.length} transport requirements configured.`,
  });

  warnings.push({
    type: "check",
    text: `${formData.groupReadinessChecklist.length} group readiness checklist items configured.`,
  });

  return (
    <div className="flex flex-col gap-5">
      {/* Review Cards Grid */}
      <div className="grid  grid-cols-1 @xl:grid-cols-2 @3xl:grid-cols-2 gap-5">
        {/* 1. Commercial Identity Summary */}
        <Card
          variant="md-shadow"
          className="px-5 py-5 gap-1 flex flex-col justify-between"
        >
          <div className="space-y-3">
            <SectionHeading
              title="Commercial Identity"
              act={
                <div className="justify-end items-end">
                  <button
                    type="button"
                    onClick={() => onGoToStep(1)}
                    className="text-xs  text-primary hover:underline flex items-center gap-1 cursor-pointer font-medium"
                  >
                    <Edit2 className="size-3" /> Edit
                  </button>
                </div>
              }
            />

            <div className="space-y-3 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Package Name:</span>
                <span className="font-medium text-foreground truncate">
                  {formData.title}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Code:</span>
                <span className="font-mono text-foreground">
                  {formData.internalCode}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Journey Type:</span>
                <Badge
                  variant="outline"
                  className="text-sm bg-primary/10 text-primary"
                >
                  {formData.journeyType}
                </Badge>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Category:</span>
                <span className="font-medium text-foreground">
                  {formData.package_category}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Length:</span>
                <span className="font-medium text-foreground">
                  {formData.duration}
                </span>
              </div>
            </div>
          </div>
        </Card>

        {/* 2. Pricing Policy Summary */}
        <Card
          variant="md-shadow"
          className="px-5 py-5 gap-1 flex flex-col justify-between"
        >
          <div className="space-y-5">
            <SectionHeading
              title="Pricing Policy"
              act={
                <button
                  type="button"
                  onClick={() => onGoToStep(2)}
                  className="text-xs text-primary hover:underline flex items-center gap-1 cursor-pointer font-medium"
                >
                  <Edit2 className="size-3" /> Edit
                </button>
              }
            />

            <div className="space-y-3 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">
                  Payment Milestones:
                </span>
                <span className="font-medium text-foreground">
                  {formData.paymentMilestones.length} Milestones
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">
                  Cancellation Policy:
                </span>
                <span className="font-medium text-foreground truncate max-w-40">
                  {formData.cancellationPolicy || "Not set"}
                </span>
              </div>
              <p className="text-[11px] text-muted-foreground pt-1">
                Room-occupancy prices and the internal cost estimate are set per
                Departure Group, not on the template.
              </p>
            </div>
          </div>
        </Card>

        {/* 3. Journey Itinerary Summary */}
        <Card
          variant="md-shadow"
          className="px-5 py-5 gap-1 flex flex-col justify-between"
        >
          <div className="space-y-5">
            <SectionHeading
              title="Journey Itinerary"
              act={
                <button
                  type="button"
                  onClick={() => onGoToStep(3)}
                  className="text-xs text-primary hover:underline flex items-center gap-1 cursor-pointer font-medium"
                >
                  <Edit2 className="size-3" /> Edit
                </button>
              }
            />

            <div className="space-y-3 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Itinerary Days:</span>
                <span className="font-medium text-primary">
                  {formData.itinerary.length} of {formData.days} Configured
                </span>
              </div>
              <p className="text-[11px] text-muted-foreground">
                Flight routing is set per Departure Group, not on the template.
              </p>
            </div>
          </div>
        </Card>

        {/* 4. Service Standards Summary */}
        <Card
          variant="md-shadow"
          className="px-5 py-5 gap-1 flex flex-col justify-between"
        >
          <div className="space-y-5">
            <SectionHeading
              title="Service Standards"
              act={
                <button
                  type="button"
                  onClick={() => onGoToStep(4)}
                  className="text-xs text-primary hover:underline flex items-center gap-1 cursor-pointer font-medium"
                >
                  <Edit2 className="size-3" /> Edit
                </button>
              }
            />

            <div className="space-y-3 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Makkah Hotel:</span>
                <span className=" text-foreground">
                  {formData.makkahAccommodationStandard} (
                  {formData.makkahNights}N)
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Madinah Hotel:</span>
                <span className=" text-foreground">
                  {formData.madinahAccommodationStandard} (
                  {formData.madinahNights}N)
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">
                  Included Services:
                </span>
                <span className="font-medium text-foreground">
                  {formData.includedServices.length} Promised Services
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Transport Routes:</span>
                <span className=" text-foreground">
                  {formData.transportRequirements.length} Routes
                </span>
              </div>
            </div>
          </div>
        </Card>

        {/* 5. Traveller Requirements Summary */}
        <Card
          variant="md-shadow"
          className="px-5 py-5 gap-1 flex flex-col justify-between"
        >
          <div className="space-y-5">
            <SectionHeading
              title="Traveller Requirements"
              act={
                <button
                  type="button"
                  onClick={() => onGoToStep(5)}
                  className="text-xs text-primary hover:underline flex items-center gap-1 cursor-pointer font-medium"
                >
                  <Edit2 className="size-3" /> Edit
                </button>
              }
            />

            <div className="space-y-3 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Document Rules:</span>
                <span className="font-medium text-foreground">
                  {formData.documentRequirements.length} Documents
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Seat Reservation:</span>
                <span className="text-foreground truncate">
                  {formData.seatReservationRule}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Comm Templates:</span>
                <span className=" text-foreground">
                  {formData.selectedCommunicationTemplates.length} Selected
                </span>
              </div>
            </div>
          </div>
        </Card>

        {/* 6. Group Defaults Summary */}
        <Card
          variant="md-shadow"
          className="px-5 py-5 gap-1 flex flex-col justify-between"
        >
          <div className="space-y-5">
            <SectionHeading
              title="Group Creation Defaults"
              act={
                <button
                  type="button"
                  onClick={() => onGoToStep(6)}
                  className="text-xs text-primary hover:underline flex items-center gap-1 cursor-pointer font-medium"
                >
                  <Edit2 className="size-3" /> Edit
                </button>
              }
            />

            <div className="space-y-3 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Target Capacity:</span>
                <span className="font-medium text-foreground">
                  {formData.defaultGroupCapacity} Pilgrims
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Min Group Size:</span>
                <span className="fon text-foreground">
                  {formData.minGroupSize} Pilgrims
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">
                  Readiness Checklist:
                </span>
                <span className="font-medium text-primary">
                  {formData.groupReadinessChecklist.length} Items
                </span>
              </div>
            </div>
          </div>
        </Card>
      </div>

      {/* Warnings & Checks Section */}
      <div className=" flex flex-col  gap-5">
        <SectionHeading title=" Readiness Checks" />

        <div className="space-y-3 pb-5">
          {blockingIssues.length > 0 ? (
            <div role="alert" className="space-y-3">
              {blockingIssues.map((issue) => (
                <Card
                  variant="md-shadow"
                  key={issue}
                  className={cn(
                    "px-3 py-3 border-none! ring-none! rounded-sm flex-row  flex items-center gap-2",
                    TONE_STAT_CARD.danger,
                    TONE_TEXT.danger,
                  )}
                >
                  <AlertTriangle
                    className={cn("size-4 shrink-0", TONE_TEXT.danger)}
                  />
                  <span>Fix before publishing: {issue}</span>
                </Card>
              ))}
            </div>
          ) : null}
          {warnings.map((w, i) => {
            const tone = WARNING_TONE[w.type];
            return (
              <Card
                variant="md-shadow"
                key={i}
                className={cn(
                  "px-3 py-3 border-none! ring-none! rounded-sm flex-row  flex items-center gap-2",
                  TONE_STAT_CARD[tone],
                  TONE_TEXT[tone],
                )}
              >
                {w.type === "warning" ? (
                  <AlertTriangle
                    className={cn("size-4 shrink-0", TONE_TEXT.warning)}
                  />
                ) : (
                  <CheckCircle2
                    className={cn("size-4 shrink-0", TONE_TEXT.success)}
                  />
                )}
                <span>{w.text}</span>
              </Card>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export default StepReviewPublish;
