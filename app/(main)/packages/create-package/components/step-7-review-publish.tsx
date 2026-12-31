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
import { cn } from "@/lib/utils";
import {
  TONE_STAT_CARD,
  TONE_TEXT,
  type Tone,
} from "@/lib/ui/tone";
import SectionHeading from "@/components/shared/section-heading";
import { UI_ROW, UI_STACK, UI_TEXT } from "@/design-tokens";

const WARNING_TONE: Record<"warning" | "check", Tone> = {
  warning: "warning",
  check: "success",
};

function SummaryCard({
  title,
  onEdit,
  spacing = "space-y-5",
  children,
}: {
  title: string;
  onEdit: () => void;
  spacing?: string;
  children: React.ReactNode;
}) {
  return (
    <Card
      variant="md-shadow"
      className={`${UI_STACK.xs} px-5 py-5 justify-between`}
    >
      <div className={spacing}>
        <SectionHeading
          title={title}
          act={
            <button
              type="button"
              onClick={onEdit}
              className={`${UI_ROW.tight} text-xs text-primary hover:underline cursor-pointer font-medium`}
            >
              <Edit2 className="size-3" /> Edit
            </button>
          }
        />
        <div className={`${UI_STACK.md} text-sm`}>{children}</div>
      </div>
    </Card>
  );
}

function SummaryRow({
  label,
  className = "font-medium text-foreground",
  children,
}: {
  label: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex justify-between">
      <span className="text-muted-foreground">{label}:</span>
      <span className={className}>{children}</span>
    </div>
  );
}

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
    <div className={UI_STACK.page}>
      {/* Review Cards Grid */}
      <div className="grid  grid-cols-1 @xl:grid-cols-2 @3xl:grid-cols-2 gap-5">
        <SummaryCard
          title="Commercial Identity"
          spacing="space-y-3"
          onEdit={() => onGoToStep(1)}
        >
          <SummaryRow label="Package Name" className="font-medium text-foreground truncate">
            {formData.title}
          </SummaryRow>
          <SummaryRow label="Code" className="font-mono text-foreground">
            {formData.internalCode}
          </SummaryRow>
          <div className="flex justify-between">
            <span className="text-muted-foreground">Journey Type:</span>
            <Badge
              variant="outline"
              className="text-sm bg-primary/10 text-primary"
            >
              {formData.journeyType}
            </Badge>
          </div>
          <SummaryRow label="Category">{formData.package_category}</SummaryRow>
          <SummaryRow label="Length">{formData.duration}</SummaryRow>
        </SummaryCard>

        <SummaryCard title="Pricing Policy" onEdit={() => onGoToStep(2)}>
          <SummaryRow label="Payment Milestones">
            {formData.paymentMilestones.length} Milestones
          </SummaryRow>
          <SummaryRow label="Cancellation Policy" className="font-medium text-foreground truncate max-w-40">
            {formData.cancellationPolicy || "Not set"}
          </SummaryRow>
          <p className={`${UI_TEXT.caption} pt-1`}>
            Room-occupancy prices and the internal cost estimate are set per
            Departure Group, not on the template.
          </p>
        </SummaryCard>

        <SummaryCard title="Journey Itinerary" onEdit={() => onGoToStep(3)}>
          <SummaryRow label="Itinerary Days" className="font-medium text-primary">
            {formData.itinerary.length} of {formData.days} Configured
          </SummaryRow>
          <p className={UI_TEXT.caption}>
            Flight routing is set per Departure Group, not on the template.
          </p>
        </SummaryCard>

        <SummaryCard title="Service Standards" onEdit={() => onGoToStep(4)}>
          <SummaryRow label="Makkah Hotel" className="text-foreground">
            {formData.makkahAccommodationStandard} ({formData.makkahNights}N)
          </SummaryRow>
          <SummaryRow label="Madinah Hotel" className="text-foreground">
            {formData.madinahAccommodationStandard} ({formData.madinahNights}N)
          </SummaryRow>
          <SummaryRow label="Included Services">
            {formData.includedServices.length} Promised Services
          </SummaryRow>
          <SummaryRow label="Transport Routes" className="text-foreground">
            {formData.transportRequirements.length} Routes
          </SummaryRow>
        </SummaryCard>

        <SummaryCard title="Traveller Requirements" onEdit={() => onGoToStep(5)}>
          <SummaryRow label="Document Rules">
            {formData.documentRequirements.length} Documents
          </SummaryRow>
          <SummaryRow label="Seat Reservation" className="text-foreground truncate">
            {formData.seatReservationRule}
          </SummaryRow>
          <SummaryRow label="Comm Templates" className="text-foreground">
            {formData.selectedCommunicationTemplates.length} Selected
          </SummaryRow>
        </SummaryCard>

        <SummaryCard title="Group Creation Defaults" onEdit={() => onGoToStep(6)}>
          <SummaryRow label="Target Capacity">
            {formData.defaultGroupCapacity} Pilgrims
          </SummaryRow>
          <SummaryRow label="Min Group Size">
            {formData.minGroupSize} Pilgrims
          </SummaryRow>
          <SummaryRow label="Readiness Checklist" className="font-medium text-primary">
            {formData.groupReadinessChecklist.length} Items
          </SummaryRow>
        </SummaryCard>
      </div>

      {/* Warnings & Checks Section */}
      <div className={UI_STACK.page}>
        <SectionHeading title=" Readiness Checks" />

        <div className={`${UI_STACK.md} pb-5`}>
          {blockingIssues.length > 0 ? (
            <div role="alert" className={UI_STACK.md}>
              {blockingIssues.map((issue) => (
                <Card
                  variant="md-shadow"
                  key={issue}
                  className={cn(
                    UI_ROW.default, "px-3 py-3 border-none! ring-none! rounded-sm flex-row",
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
                  UI_ROW.default, "px-3 py-3 border-none! ring-none! rounded-sm flex-row",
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
