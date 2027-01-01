"use client";

import { useDataLabel } from "@/lib/i18n/use-data-label";
import React from "react";
import { MessageSquareText } from "lucide-react";

import type { AddLeadFormData, LeadPackageRow } from "../../types";
import {
  CONTACT_CHANNEL_LABELS,
  FOLLOW_UP_TYPE_LABELS,
  JOURNEY_TYPE_LABELS,
  ROOM_PREFERENCE_LABELS,
  SOURCE_LABELS,
  STAGE_LABELS,
  TEMPERATURE_LABELS,
  formatCurrencyLKR,
  localInputToIso,
} from "../../utils";
import type { StaffRow } from "@/lib/types/leads";
import OpportunityPreviewCard from "./opportunity-preview-card";
import { cn } from "@/lib/utils";
import SectionHeading from "@/components/shared/section-heading";
import FormDataLabel from "@/components/ui/form-data-label";
import { UI_ICON, UI_ROW, UI_STACK, UI_TEXT } from "@/design-tokens";

interface LeadReviewSummaryProps {
  formData: AddLeadFormData;
  packages: LeadPackageRow[];
  staffOptions: StaffRow[];
}

/* ── tiny helpers ─────────────────────────────────────────────────────────── */

function Field({
  label,
  value,
  full,
}: {
  label: string;
  value: React.ReactNode;
  full?: boolean;
}) {
  const say = useDataLabel();
  if (!value && value !== 0) return null;
  return (
    <div className={cn("flex flex-col gap-0.5 min-w-0", full && "@lg:col-span-2")}>
      <span className={`${UI_TEXT.caption} font-medium`}>
        {label}
      </span>
      <span className={`${UI_TEXT.bodyStrong} leading-tight wrap-break-word`}>
        {typeof value === "string" ? say(value) : value}
      </span>
    </div>
  );
}

function Divider() {
  return <hr className="border-border/40 my-1" />;
}

/* ── date formatter ───────────────────────────────────────────────────────── */
function formatFollowUpDate(localInput: string): string | null {
  const iso = localInputToIso(localInput);
  if (!iso) return null;
  return new Date(iso).toLocaleString("en-LK", {
    timeZone: "Asia/Colombo",
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/* ══════════════════════════════════════════════════════════════════════════ */

export default function LeadReviewSummary({
  formData,
  packages,
  staffOptions,
}: LeadReviewSummaryProps) {
  const say = useDataLabel();
  const assigneeName =
    staffOptions.find((s) => s.id === formData.assignedToId)?.name ?? "—";
  const ownerName =
    staffOptions.find((s) => s.id === formData.followUpOwnerId)?.name ?? "—";

  const selectedPackage = packages.find((p) => p.id === formData.packageId);
  const packageLabel = selectedPackage
    ? `${selectedPackage.name} — ${formatCurrencyLKR(selectedPackage.price_per_person_lkr)}/pax`
    : "Not decided (custom proposal)";

  const followUpDate = formatFollowUpDate(formData.nextFollowUpAt);

  return (
    <div className={UI_STACK.card}>
      {/* ── Estimated pipeline value ─────────────────────────────────────── */}
      <OpportunityPreviewCard
        packages={packages}
        journeyType={formData.journeyType}
        packageId={formData.packageId}
        roomPreference={formData.roomPreference}
        adults={formData.adults}
        childrenCount={formData.children}
      />

      {/* ── Contact Details ──────────────────────────────────────────────── */}
      <section className={`${UI_STACK.md} border-b border-border/50 pb-5 last:border-b-0 last:pb-0`}>
        <SectionHeading title={say("Contact Details")} />
        <div className="grid grid-cols-1 gap-x-6 gap-y-3 @lg:grid-cols-2 @3xl:grid-cols-3">
          <FormDataLabel label={say("Full Name")} value={formData.fullName || "-"} />
          <FormDataLabel label={say("Mobile")} value={formData.mobile || "-"} />
          <FormDataLabel label={say("Email")} value={formData.email || "-"} />

          <FormDataLabel label={say("City")} value={formData.city || "-"} />

          <FormDataLabel
            label={say("Language")}
            value={formData.preferredLanguage || "-"}
          />
          <FormDataLabel
            label={say("Preferred Channel")}
            value={CONTACT_CHANNEL_LABELS[formData.preferredChannel] || "-"}
          />
        </div>
      </section>

      <section className={`${UI_STACK.md} border-b border-border/50 pb-5 last:border-b-0 last:pb-0`}>
        <SectionHeading title={say("Sales Setup")} />
        <div className="grid grid-cols-1 gap-x-6 gap-y-3 @lg:grid-cols-2 @3xl:grid-cols-3">
          <FormDataLabel
            label={say("Lead Source")}
            value={SOURCE_LABELS[formData.source]}
          />
          {formData.source === "REFERRAL" && formData.referralName && (
            <FormDataLabel label={say("Referred By")} value={formData.referralName} />
          )}
          {formData.campaignReference && (
            <FormDataLabel
              label={say("Campaign / Ref")}
              value={formData.campaignReference}
            />
          )}
          <FormDataLabel label={say("Assigned To")} value={assigneeName} />
          <FormDataLabel
            label={say("Pipeline Stage")}
            value={STAGE_LABELS[formData.stage]}
          />
          <FormDataLabel
            label={say("Temperature")}
            value={TEMPERATURE_LABELS[formData.temperature]}
          />
        </div>
      </section>

      {/* ── Travel Interest ──────────────────────────────────────────────── */}
      <section className={`${UI_STACK.md} border-b border-border/50 pb-5 last:border-b-0 last:pb-0`}>
        <SectionHeading title={say("Travel Interest")} />
        <div className="grid grid-cols-1 gap-x-6 gap-y-3 @lg:grid-cols-2 @3xl:grid-cols-3">
          <FormDataLabel
            label={say("Journey Type")}
            value={JOURNEY_TYPE_LABELS[formData.journeyType]}
          />

          <Field label={say("Interested In")} value={formData.interestedIn} />
          <FormDataLabel
            label={say("Preferred Period")}
            value={formData.preferredPeriod}
          />
          <FormDataLabel label={say("Desired Package")} value={packageLabel} />
          <FormDataLabel
            label={say("Travellers")}
            value={`${formData.adults} Adult${formData.adults !== 1 ? "s" : ""}${
              formData.children
                ? ` · ${formData.children} Child${formData.children !== 1 ? "ren" : ""}`
                : ""
            }`}
          />
          <FormDataLabel
            label={say("Room Preference")}
            value={ROOM_PREFERENCE_LABELS[formData.roomPreference]}
          />
          <FormDataLabel
            label={say("Departure City")}
            value={formData.departureCity}
          />
          <FormDataLabel label={say("Budget Range")} value={formData.budgetRange} />
          {formData.quotaWaitlistInterest && (
            <FormDataLabel
              label={say("Hajj Quota")}
              value="Interested in official quota / waitlist registration"
            />
          )}
        </div>
      </section>

      {/* ── Next Action ──────────────────────────────────────────────────── */}
      <section className={`${UI_STACK.md} border-b border-border/50 pb-5 last:border-b-0 last:pb-0`}>
        <SectionHeading title={say("Next Action")} />
        <div className="grid grid-cols-1 gap-x-6 gap-y-3 @lg:grid-cols-2 @3xl:grid-cols-3">
          <FormDataLabel
            label={say("Follow-Up Date")}
            value={followUpDate?.toString() || "-"}
          />
          <FormDataLabel
            label={say("Type")}
            value={FOLLOW_UP_TYPE_LABELS[formData.followUpType]}
          />
          <FormDataLabel label={say("Assigned To")} value={ownerName} />
        </div>

        {formData.notes && (
          <>
            <Divider />
            <div className={UI_STACK.xs}>
              <span className={`${UI_ROW.tight} ${UI_TEXT.caption} font-medium`}>
                <MessageSquareText className={UI_ICON.xs} />
                {say("Notes")}
              </span>
              <p className={`${UI_TEXT.body} leading-relaxed whitespace-pre-wrap`}>
                {formData.notes}
              </p>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
