"use client";

import { useDataLabel } from "@/lib/i18n/use-data-label";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, SelectMenu } from "@/components/shared/form-field";
import { InputGroupInput } from "@/components/ui/input-group";
import { AlertTriangle, CheckCircle2 } from "lucide-react";

import type { DuplicateLeadSummary } from "@/lib/data/leads/leads-repository";
import { STAGE_LABELS } from "../../utils";
import {
  TONE_BADGE_BORDER,
  TONE_CLASS,
  TONE_STAT_CARD,
  TONE_TEXT,
} from "@/lib/ui/tone";
import { cn } from "@/lib/utils";
import { ButtonGroup } from "@/components/ui/button-group";
import { UI_ICON, UI_ROW, UI_STACK, UI_TEXT } from "@/design-tokens";

interface DuplicateCheckSectionProps {
  mobile: string;
  onMobileChange: (value: string) => void;
  /** The existing lead that shares this mobile or email, resolved by the caller. */
  duplicate: {
    lead: DuplicateLeadSummary;
    matchedOn: "mobile" | "email";
  } | null;
  duplicateReason: string;
  onDuplicateReasonChange: (value: string) => void;
  createAnyway: boolean;
  onCreateAnywayChange: (value: boolean) => void;
  /**
   * Where the lookup stands, when the caller looks the lead up asynchronously.
   * Left out when `duplicate` is already known synchronously.
   */
  checkStatus?: "idle" | "checking" | "clear" | "found" | "failed";
}

const DUPLICATE_REASONS = [
  {
    value: "different-enquiry",
    label: "Different travel enquiry (Umrah vs Hajj)",
  },
  { value: "family-member", label: "Family member sharing the same number" },
  { value: "changed-details", label: "Contact details have changed" },
  { value: "staff-verified", label: "Other — staff verified" },
];

export default function DuplicateCheckSection({
  mobile,
  onMobileChange,
  duplicate,
  duplicateReason,
  onDuplicateReasonChange,
  createAnyway,
  onCreateAnywayChange,
  checkStatus,
}: DuplicateCheckSectionProps) {
  const say = useDataLabel();
  const digits = mobile.replace(/\D/g, "");
  const checked = digits.length >= 9;
  const isChecking = checkStatus === "checking";
  const checkFailed = checkStatus === "failed";
  const showClear = checked && !duplicate && !isChecking && !checkFailed;

  return (
    <div className={UI_STACK.md}>
      <div className={`${UI_STACK.sm} items-start justify-start w-full`}>
        <Field label={say("WhatsApp / mobile number")} required className="w-full max-w-md">
          {/* `type="tel"`, not `type="number"`: a number input rejects spaces,
              eats leading zeros and changes value on scroll. */}
          <ButtonGroup className="w-full">
            <InputGroupInput
              value="+94"
              className="flex-1"
              readOnly
              tabIndex={-1}
              aria-label={say("Country code")}
            />
            <InputGroupInput
              id="duplicate-mobile"
              aria-label={say("WhatsApp or mobile number")}
              type="tel"
              inputMode="numeric"
              autoComplete="tel-national"
              placeholder="77 123 4567"
              aria-describedby="duplicate-mobile-status"
              value={mobile}
              onChange={(event) => onMobileChange(event.target.value)}
              className="flex-6 tabular-nums"
            />
          </ButtonGroup>
        </Field>

        <p
          id="duplicate-mobile-status"
          aria-live="polite"
          className={cn(
            "text-xs flex items-center gap-1.5",
            showClear
              ? cn("font-medium", TONE_TEXT.success)
              : checkFailed
                ? cn("font-medium", TONE_TEXT.warning)
                : "text-muted-foreground",
          )}
        >
          {showClear ? (
            <>
              <CheckCircle2 className={UI_ICON.sm} />{" "}{say("No existing lead uses this number. You can continue.")}
            </>
          ) : isChecking ? (
            say("Checking for an existing lead…")
          ) : checkFailed ? (
            say("We could not check just now. You can continue; the check runs again when you create the lead.")
          ) : !checked ? (
            say("Enter the mobile number to check whether this person is already in the CRM.")
          ) : null}
        </p>

        {duplicate && (
          <div
            role="alert"
            className={cn(
              "w-full rounded-sm p-4 text-sm flex flex-col gap-2.5",
              TONE_STAT_CARD.warning,
            )}
          >
            <div className="flex items-start justify-between gap-2">
              <div
                className={cn(
                  "flex items-center gap-2 text-xs font-semibold",
                  TONE_TEXT.warning,
                )}
              >
                <AlertTriangle
                  className={cn("size-4 shrink-0", TONE_TEXT.warning)}
                />
                {say("Existing lead with the same")}{" "}
                {duplicate.matchedOn === "mobile" ? "mobile" : "email"}
              </div>
              <Badge
                variant="outline"
                className={cn(
                  TONE_CLASS.warning,
                  TONE_BADGE_BORDER.warning,
                  "text-[10px]",
                )}
              >
                {STAGE_LABELS[duplicate.lead.stage]}
              </Badge>
            </div>

            <div
              className={cn(
                "bg-background/60 p-2.5 rounded-sm border text-xs flex flex-col gap-0.5",
                TONE_BADGE_BORDER.warning,
              )}
            >
              <span className={UI_TEXT.emphasis}>
                {duplicate.lead.name}{" "}
                <span className="tabular-nums text-muted-foreground font-normal">
                  ({duplicate.lead.reference})
                </span>
              </span>
              <span className="text-muted-foreground tabular-nums">
                {duplicate.lead.mobile}
                {duplicate.lead.email ? ` · ${duplicate.lead.email}` : ""}
              </span>
              <span className={`${UI_TEXT.caption} mt-0.5`}>
                {say("Owner:")}{" "}
                <strong className="text-foreground">
                  {duplicate.lead.assignedToName}
                </strong>{" "}
                {say("· Interested in")}{" "}<strong>{duplicate.lead.interestedIn}</strong>
              </span>
            </div>

            <div
              className={cn(
                "flex flex-col gap-2 pt-1 border-t",
                TONE_BADGE_BORDER.warning,
              )}
            >
              <p className={cn("text-xs font-medium", TONE_TEXT.warning)}>
                {say("To create a separate lead anyway, choose a reason:")}
              </p>
              <div className={UI_ROW.actions}>
                <Field label={say("Reason")} className="w-full max-w-md">
                  <SelectMenu
                    label={say("Reason for a separate lead")}
                    value={duplicateReason}
                    options={DUPLICATE_REASONS}
                    onChange={onDuplicateReasonChange}
                  />
                </Field>

                {duplicateReason && (
                  <label className={`${UI_TEXT.label} ${UI_ROW.icon} cursor-pointer select-none`}>
                    <Checkbox
                      checked={createAnyway}
                      onCheckedChange={(value) =>
                        onCreateAnywayChange(value === true)
                      }
                    />
                    {say("Proceed with creation")}
                  </label>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
