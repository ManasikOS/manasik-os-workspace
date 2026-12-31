"use client";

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
  if (!value && value !== 0) return null;
  return (
    <div className={cn("flex flex-col gap-0.5 min-w-0", full && "@lg:col-span-2")}>
      <span className={`${UI_TEXT.caption} font-medium`}>
        {label}
      </span>
      <span className={`${UI_TEXT.bodyStrong} leading-tight wrap-break-word`}>
        {value}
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
        <SectionHeading title="Contact Details" />
        <div className="grid grid-cols-1 gap-x-6 gap-y-3 @lg:grid-cols-2 @3xl:grid-cols-3">
          <FormDataLabel label="Full Name" value={formData.fullName || "-"} />
          <FormDataLabel label="Mobile" value={formData.mobile || "-"} />
          <FormDataLabel label="Email" value={formData.email || "-"} />

          <FormDataLabel label="City" value={formData.city || "-"} />

          <FormDataLabel
            label="Language"
            value={formData.preferredLanguage || "-"}
          />
          <FormDataLabel
            label="Preferred Channel"
            value={CONTACT_CHANNEL_LABELS[formData.preferredChannel] || "-"}
          />
        </div>
      </section>

      <section className={`${UI_STACK.md} border-b border-border/50 pb-5 last:border-b-0 last:pb-0`}>
        <SectionHeading title="Sales Setup" />
        <div className="grid grid-cols-1 gap-x-6 gap-y-3 @lg:grid-cols-2 @3xl:grid-cols-3">
          <FormDataLabel
            label="Lead Source"
            value={SOURCE_LABELS[formData.source]}
          />
          {formData.source === "REFERRAL" && formData.referralName && (
            <FormDataLabel label="Referred By" value={formData.referralName} />
          )}
          {formData.campaignReference && (
            <FormDataLabel
              label="Campaign / Ref"
              value={formData.campaignReference}
            />
          )}
          <FormDataLabel label="Assigned To" value={assigneeName} />
          <FormDataLabel
            label="Pipeline Stage"
            value={STAGE_LABELS[formData.stage]}
          />
          <FormDataLabel
            label="Temperature"
            value={TEMPERATURE_LABELS[formData.temperature]}
          />
        </div>
      </section>

      {/* ── Travel Interest ──────────────────────────────────────────────── */}
      <section className={`${UI_STACK.md} border-b border-border/50 pb-5 last:border-b-0 last:pb-0`}>
        <SectionHeading title="Travel Interest" />
        <div className="grid grid-cols-1 gap-x-6 gap-y-3 @lg:grid-cols-2 @3xl:grid-cols-3">
          <FormDataLabel
            label="Journey Type"
            value={JOURNEY_TYPE_LABELS[formData.journeyType]}
          />

          <Field label="Interested In" value={formData.interestedIn} />
          <FormDataLabel
            label="Preferred Period"
            value={formData.preferredPeriod}
          />
          <FormDataLabel label="Desired Package" value={packageLabel} />
          <FormDataLabel
            label="Travellers"
            value={`${formData.adults} Adult${formData.adults !== 1 ? "s" : ""}${
              formData.children
                ? ` · ${formData.children} Child${formData.children !== 1 ? "ren" : ""}`
                : ""
            }`}
          />
          <FormDataLabel
            label="Room Preference"
            value={ROOM_PREFERENCE_LABELS[formData.roomPreference]}
          />
          <FormDataLabel
            label="Departure City"
            value={formData.departureCity}
          />
          <FormDataLabel label="Budget Range" value={formData.budgetRange} />
          {formData.quotaWaitlistInterest && (
            <FormDataLabel
              label="Hajj Quota"
              value="Interested in official quota / waitlist registration"
            />
          )}
        </div>
      </section>

      {/* ── Next Action ──────────────────────────────────────────────────── */}
      <section className={`${UI_STACK.md} border-b border-border/50 pb-5 last:border-b-0 last:pb-0`}>
        <SectionHeading title="Next Action" />
        <div className="grid grid-cols-1 gap-x-6 gap-y-3 @lg:grid-cols-2 @3xl:grid-cols-3">
          <FormDataLabel
            label="Follow-Up Date"
            value={followUpDate?.toString() || "-"}
          />
          <FormDataLabel
            label="Type"
            value={FOLLOW_UP_TYPE_LABELS[formData.followUpType]}
          />
          <FormDataLabel label="Assigned To" value={ownerName} />
        </div>

        {formData.notes && (
          <>
            <Divider />
            <div className={UI_STACK.xs}>
              <span className={`${UI_ROW.tight} ${UI_TEXT.caption} font-medium`}>
                <MessageSquareText className={UI_ICON.xs} />
                Notes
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
