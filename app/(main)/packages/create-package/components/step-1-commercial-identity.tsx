"use client";

import React, { useState, useEffect, useRef } from "react";
import {
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ToneBadge } from "@/components/ui/tone-badge";
import { PACKAGE_LIMITS } from "@/lib/validations/packages";
import {
  PACKAGE_CATEGORY,
  type PackageFormData,
  type JourneyType,
} from "../types";
import type { PackageFieldErrors } from "../schemas";
import {
  checkPackageCodeAction,
  getNextPackageCodeAction,
  type PackageCodeCheckResult,
} from "../../actions";
import { Field, parseCount, SelectField, TextAreaField, TextField } from "./shared";

/** What the editor remembers about the package code while this step is not open. */
export interface PackageCodeState {
  /** The code just generated or already saved: known to be this package's, so not asked about. */
  trusted: string | null;
  check: { code: string; result: PackageCodeCheckResult } | null;
  setCheck: (check: { code: string; result: PackageCodeCheckResult }) => void;
  setGenerated: (code: string) => void;
}

interface StepCommercialIdentityProps {
  formData: PackageFormData;
  setFormData: React.Dispatch<React.SetStateAction<PackageFormData>>;
  /** Row id once the draft exists, so the package's own code is not reported as already used. */
  currentPackageId?: string | null;
  packageCode: PackageCodeState;
  /** Messages for this step's fields; only passed once the step has been visited and left. */
  fieldErrors?: PackageFieldErrors | null;
}

const JOURNEY_TYPES: JourneyType[] = ["Umrah", "Hajj", "Early Registration"];

const withLength = (form: PackageFormData, days: number, nights: number): PackageFormData => ({
  ...form,
  days,
  nights,
  duration: `${days} Days / ${nights} Nights`,
});

/** Days or nights. Typed text is kept as typed until a usable number is in it, so the box can be cleared and retyped. */
function LengthInput({
  label,
  min,
  value,
  invalid,
  onCommit,
}: {
  label: string;
  min: number;
  value: number;
  invalid: boolean;
  onCommit: (value: number) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <TextField
      label={label}
      required
      type="number"
      min={min}
      max={PACKAGE_LIMITS.maxDays}
      value={draft ?? value}
      aria-invalid={invalid ? true : undefined}
      onChange={(e) => {
        setDraft(e.target.value);
        const parsed = parseInt(e.target.value, 10);
        if (parsed >= min) onCommit(Math.min(PACKAGE_LIMITS.maxDays, parsed));
      }}
      onBlur={() => setDraft(null)}
    />
  );
}

export const StepCommercialIdentity: React.FC<StepCommercialIdentityProps> = ({
  formData,
  setFormData,
  currentPackageId = null,
  packageCode,
  fieldErrors = null,
}) => {
  // Kept with the code it was checked for, so a stale answer is never shown for a newer code.
  const {
    trusted: trustedCode,
    check: packageCodeCheck,
    setCheck: setPackageCodeCheck,
    setGenerated: setGeneratedCode,
  } = packageCode;
  const checkedCode = packageCodeCheck?.code;
  const typedPackageCode = formData.internalCode.trim();

  // A new package starts with no code: fetch the next unused one for the read-only field.
  const needsGeneratedPackageCode = !typedPackageCode;
  const [packageCodeError, setPackageCodeError] = useState<string | null>(null);
  const [packageCodeRetry, setPackageCodeRetry] = useState(0);
  useEffect(() => {
    if (!needsGeneratedPackageCode) return;
    let cancelled = false;
    (async () => {
      try {
        const result = await getNextPackageCodeAction();
        if (cancelled) return;
        if (!result.ok) {
          setPackageCodeError(result.error);
          return;
        }
        setPackageCodeError(null);
        setGeneratedCode(result.code);
      } catch (error) {
        if (cancelled) return;
        console.error("Could not generate a package code", error);
        setPackageCodeError(
          "Could not generate a package code. Check your connection and try again.",
        );
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [needsGeneratedPackageCode, packageCodeRetry, setGeneratedCode]);

  // Asks the server whether the code is still free, half a second after it changes.
  useEffect(() => {
    if (!typedPackageCode || typedPackageCode === trustedCode || typedPackageCode === checkedCode) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const result = await checkPackageCodeAction({
          code: typedPackageCode,
          packageId: currentPackageId,
        });
        if (!cancelled) setPackageCodeCheck({ code: typedPackageCode, result });
      } catch {
        // Offline or a rotated action id: the save itself still reports a clash.
      }
    }, 500);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [typedPackageCode, trustedCode, checkedCode, currentPackageId, setPackageCodeCheck]);

  const shownPackageCodeCheck =
    packageCodeCheck && packageCodeCheck.code === typedPackageCode
      ? packageCodeCheck.result
      : null;
  const packageCodeSuggestion =
    shownPackageCodeCheck &&
    shownPackageCodeCheck.ok &&
    !shownPackageCodeCheck.available
      ? shownPackageCodeCheck.suggestion
      : null;

  const linkedToCapacity = useRef({ group: false, max: false });

  const updateField = <K extends keyof PackageFormData>(
    field: K,
    value: PackageFormData[K],
  ) => {
    setFormData((prev) => {
      const next = { ...prev, [field]: value };
      // Sync journeyType & category
      if (field === "journeyType") {
        next.category = value === "Hajj" ? "Hajj" : "Umrah";
      }
      // If status is changed from Open for Sale, uncheck featured
      if (field === "status" && value !== "Open for Sale") {
        next.featured = false;
      }
      return next;
    });
  };

  const firstError = (field: keyof PackageFormData) =>
    fieldErrors?.[field]?.[0];

  return (
    <div className="flex flex-col gap-5">
      {/* GROUP 1: what the package is called and how it is described */}
      <section className="flex flex-col gap-4 border-t border-border/50 pt-5 first:border-t-0 first:pt-0">
        <CardHeader>
          <CardTitle>Package identity</CardTitle>
          <CardDescription>
            The name, code and overview sales staff and customers see.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="flex flex-col gap-4 md:flex-row">
            <div className="flex flex-2 flex-col gap-1.5">
              <TextField
                label="Package Name"
                required
                maxLength={PACKAGE_LIMITS.title}
                placeholder="e.g. 14-Day Standard Umrah Package 2026"
                value={formData.title}
                aria-invalid={firstError("title") ? true : undefined}
                onChange={(e) => updateField("title", e.target.value)}
              />
              {firstError("title") ? (
                <p className="text-xs text-destructive">
                  {firstError("title")}
                </p>
              ) : null}
            </div>

            <div className="flex flex-1 flex-col gap-1.5">
              <TextField
                label="Package Code"
                required
                readOnly
                placeholder="Generating package code…"
                value={formData.internalCode}
                className="cursor-not-allowed"
                aria-invalid={packageCodeSuggestion ? true : undefined}
              />
              {packageCodeError && !typedPackageCode ? (
                <p className="text-xs text-destructive">
                  {packageCodeError}{" "}
                  <Button
                    type="button"
                    variant="link"
                    size="sm"
                    className="h-auto cursor-pointer p-0 text-xs"
                    onClick={() => setPackageCodeRetry((count) => count + 1)}
                  >
                    Try again
                  </Button>
                </p>
              ) : null}
              {packageCodeSuggestion ? (
                <p className="text-xs text-destructive">
                  Another package already uses this code. Each package needs its
                  own code.{" "}
                  <Button
                    type="button"
                    variant="link"
                    size="sm"
                    className="h-auto cursor-pointer p-0 text-xs"
                    onClick={() =>
                      updateField("internalCode", packageCodeSuggestion)
                    }
                  >
                    Use {packageCodeSuggestion}
                  </Button>
                </p>
              ) : null}
            </div>
          </div>

          <Field error={firstError("description")}>
            <TextAreaField
              label="Short Package Overview"
              required
              groupClassName="gap-0"
              rows={4}
              placeholder="Provide a clear commercial summary detailing what this package offers..."
              value={formData.description}
              aria-invalid={firstError("description") ? true : undefined}
              onChange={(e) => updateField("description", e.target.value)}
              className="text-sm"
            />
          </Field>
        </CardContent>
      </section>

      {/* GROUP 2: journey type, length and category */}
      <section className="flex flex-col gap-4 border-t border-border/50 pt-5 first:border-t-0 first:pt-0">
        <CardHeader>
          <CardTitle>Journey &amp; classification</CardTitle>
          <CardDescription>
            The type and length of the journey. A template&apos;s length is
            reusable across every departure.
          </CardDescription>
          <CardAction>
            {/* Status is deliberately NOT editable here. It used to be a
                dropdown that wrote straight to the row through draft
                autosave, which let anyone who can edit a package publish,
                close sales on, or archive it — bypassing the publish
                completeness check and the `publishPackage` /
                `archiveOrRestorePackage` capabilities entirely. Lifecycle
                changes now only happen through the dedicated actions on the
                package list and detail screens, which re-check capability
                and re-run validation server-side. See
                docs/modules/packages-production-readiness-plan.md, finding A1. */}
            <ToneBadge
              tone={formData.status === "Draft" ? "neutral" : "brand"}
              label={`Status: ${formData.status}`}
            />
          </CardAction>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="grid grid-cols-1 gap-4 @lg:grid-cols-3">
            <SelectField
              label="Journey Type"
              value={formData.journeyType}
              options={JOURNEY_TYPES}
              onSelect={(type) => updateField("journeyType", type)}
              inputClassName="cursor-pointer"
            />

            <Field error={firstError("days")}>
              <LengthInput
                label="Days"
                min={1}
                value={formData.days}
                invalid={Boolean(firstError("days"))}
                onCommit={(days) =>
                  setFormData((prev) =>
                    days === prev.days
                      ? prev
                      : withLength(prev, days, Math.max(0, days - 1)),
                  )
                }
              />
            </Field>

            <Field error={firstError("nights")}>
              <LengthInput
                label="Nights"
                min={0}
                value={formData.nights}
                invalid={Boolean(firstError("nights"))}
                onCommit={(nights) =>
                  setFormData((prev) => withLength(prev, prev.days, nights))
                }
              />
            </Field>
          </div>

          <div className="flex flex-col gap-1.5">
            <SelectField
              label="Package Category"
              required
              value={formData.package_category}
              options={PACKAGE_CATEGORY}
              onSelect={(cat) => updateField("package_category", cat)}
              placeholder="Select Category"
              invalid={Boolean(firstError("package_category"))}
              inputClassName="cursor-pointer"
              contentClassName="w-56"
              itemClassName="cursor-pointer"
            />
            {firstError("package_category") ? (
              <p className="text-xs text-destructive">
                {firstError("package_category")}
              </p>
            ) : null}
            <p className="text-xs text-muted-foreground">
              Status changes (Publish, Close Sales, Archive) happen from the
              package list or detail page, not here.
            </p>
          </div>
        </CardContent>
      </section>

      {/* GROUP 3: default group sizing */}
      <section className="flex flex-col gap-4 border-t border-border/50 pt-5 first:border-t-0 first:pt-0">
        <CardHeader>
          <CardTitle>Group capacity &amp; sizing</CardTitle>
          <CardDescription>
            Defaults copied into each Departure Group created from this package.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 gap-4 @lg:grid-cols-2 @3xl:grid-cols-4">
            <Field
              error={firstError("defaultCapacity")}
              hint="Default target pilgrims per departure group"
            >
              <TextField
                label="Default Group Capacity"
                required
                type="number"
                min={1}
                max={PACKAGE_LIMITS.maxCount}
                placeholder="e.g. 40"
                value={formData.defaultCapacity}
                aria-invalid={firstError("defaultCapacity") ? true : undefined}
                onFocus={() => {
                  // Which fields still follow the capacity, noted before it is edited.
                  linkedToCapacity.current = {
                    group: formData.defaultGroupCapacity === formData.defaultCapacity,
                    max: formData.maxPilgrims === formData.defaultCapacity,
                  };
                }}
                onChange={(e) => {
                  const val = parseCount(e.target.value);
                  const linked = linkedToCapacity.current;
                  setFormData((prev) => ({
                    ...prev,
                    defaultCapacity: val,
                    defaultGroupCapacity: linked.group ? val : prev.defaultGroupCapacity,
                    maxPilgrims: linked.max ? val : prev.maxPilgrims,
                  }));
                }}
              />
            </Field>

            <Field
              error={firstError("minGroupSize")}
              hint="Min bookings required to operate group"
            >
              <TextField
                label="Min Viable Group"
                required
                type="number"
                min={1}
                max={PACKAGE_LIMITS.maxCount}
                placeholder="e.g. 15"
                value={formData.minGroupSize}
                aria-invalid={firstError("minGroupSize") ? true : undefined}
                onChange={(e) =>
                  updateField("minGroupSize", parseCount(e.target.value))
                }
              />
            </Field>

            <Field hint="Auto-release unconfirmed seat reservations">
              <TextField
                label="Seat Hold Expiry"
                readOnly
                value={formData.seatHoldExpiry}
                className="cursor-not-allowed text-xs"
              />
            </Field>

            <Field hint={`1 Mutawwif per ${formData.suggestedGuideRatio} pilgrims`}>
              <TextField
                label="Guide Ratio"
                type="number"
                min={0}
                max={PACKAGE_LIMITS.maxCount}
                placeholder="e.g. 40"
                value={formData.suggestedGuideRatio}
                onChange={(e) =>
                  updateField("suggestedGuideRatio", parseCount(e.target.value))
                }
              />
            </Field>
          </div>
        </CardContent>
      </section>
    </div>
  );
};

export default StepCommercialIdentity;
