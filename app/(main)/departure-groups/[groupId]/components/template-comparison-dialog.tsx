"use client";

import { useLocale } from "next-intl";
import { useTranslations } from "next-intl";
import { useDataLabel } from "@/lib/i18n/use-data-label";
import { Badge } from "@/components/ui/badge";
import { useDepartureCapabilities } from "@/app/(main)/departure-groups/capabilities-context";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Separator } from "@/components/ui/separator";
import { type StaffRole } from "@/lib/access/departure-groups-access";
import { cn } from "@/lib/utils";
import { ArrowRight, Lock } from "lucide-react";
import React from "react";

import type {
  DepartureGroupAccommodation,
  DepartureGroupListItem,
  DepartureGroupPackageSnapshot,
  DepartureGroupPricing,
  DepartureGroupReadinessItem,
  DepartureGroupTransport,
} from "../../types";
import { formatDate, formatExactCurrency } from "../../utils";
import { TONE_TEXT } from "@/lib/ui/tone";
import { UI_STACK, UI_TEXT } from "@/design-tokens";

interface TemplateComparisonDialogProps {
  group: DepartureGroupListItem;
  snapshot: DepartureGroupPackageSnapshot;
  /** The group's CURRENT price — compared against `snapshot`'s frozen one below. */
  pricing: DepartureGroupPricing;
  accommodations: DepartureGroupAccommodation[];
  transports: DepartureGroupTransport[];
  readinessItems: DepartureGroupReadinessItem[];
  role: StaffRole;
  open: boolean;
  onClose: () => void;
}

function Line({
  label,
  frozen,
  live,
  drifted,
}: {
  label: string;
  frozen: React.ReactNode;
  live: React.ReactNode;
  drifted?: boolean;
}) {
  const say = useDataLabel();
  return (
    <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 py-2">
      <div className="min-w-0">
        <p className={UI_TEXT.caption}>{label}</p>
        <p className={`${UI_TEXT.body} truncate`}>{frozen}</p>
      </div>
      <ArrowRight
        className={cn(
          "size-3.5 shrink-0",
          drifted ? TONE_TEXT.warning : "text-border",
        )}
      />
      <div className="min-w-0 text-right">
        <p className={UI_TEXT.caption}>{say("In this group")}</p>
        <p
          className={cn(
            "text-sm truncate",
            drifted ? `${TONE_TEXT.warning} font-medium` : "text-foreground",
          )}
        >
          {live}
        </p>
      </div>
    </div>
  );
}

/**
 * Shows what this group was copied from, next to what it has become.
 *
 * There is deliberately no "apply template updates" here. The snapshot is the
 * commercial record of what each pilgrim bought — inclusions, prices, itinerary
 * — and overwriting it from a template edited months later would rewrite the
 * terms of bookings that are already sold. Drift is information for the
 * operator, not something to silently reconcile; anything that genuinely needs
 * changing is changed on the group itself, where it lands on the activity trail.
 */
const TemplateComparisonDialog = ({
  group,
  snapshot,
  pricing,
  accommodations,
  transports,
  readinessItems,
  role,
  open,
  onClose,
}: TemplateComparisonDialogProps) => {
  const locale = useLocale();
  const td = useTranslations("detail");
  const say = useDataLabel();
  const can = useDepartureCapabilities(role);

  const confirmedHotels = accommodations.filter(
    (a) => a.status === "CONFIRMED" || a.status === "COMPLETED",
  ).length;
  const confirmedTransport = transports.filter(
    (t) => t.status === "CONFIRMED" || t.status === "COMPLETED",
  ).length;
  const completedReadiness = readinessItems.filter(
    (item) => item.status === "COMPLETE",
  ).length;

  const nights = accommodations.reduce((sum, a) => sum + a.nights, 0);

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="max-w-2xl! max-h-[85vh] overflow-y-auto custom-scroll">
        <DialogHeader>
          <DialogTitle>{say("Compare with Package Template")}</DialogTitle>
          <DialogDescription>
            {snapshot.packageName} ({snapshot.packageCode}{say(") · frozen")}{" "}
            {formatDate(snapshot.copiedAt, locale)}
          </DialogDescription>
        </DialogHeader>

        <Card className="flex-row items-start gap-2 rounded-sm bg-muted/40 px-3 py-2.5 shadow-none">
          <Lock className="size-3.5 mt-0.5 shrink-0 text-muted-foreground" />
          <p className={UI_TEXT.caption}>
            {say("The left column is what this group's pilgrims bought. It never changes when the Package Template is edited, so this view is a record of drift — not something to sync. Change the group itself if a figure is wrong.")}
          </p>
        </Card>

        <div className={UI_STACK.card}>
          <div>
            <p className={`${UI_TEXT.label} mb-1`}>
              {say("Commercial terms")}
            </p>
            <div className="divide-y divide-border/30">
              <Line
                label={say("Package")}
                frozen={snapshot.packageName || "—"}
                // Fetched fresh from the live `packages` row — never read
                // off the snapshot the way `group.packageTemplateName`
                // itself is (that value is only ever the frozen name, so
                // comparing the snapshot to it can never show real drift;
                // this used to be exactly that bug — see finding C8 in
                // docs/modules/packages-production-readiness-plan.md).
                live={
                  snapshot.livePackageTitle === null
                    ? "Template no longer available"
                    : snapshot.livePackageTitle
                }
                drifted={
                  Boolean(snapshot.packageName) &&
                  snapshot.livePackageTitle !== null &&
                  snapshot.packageName !== snapshot.livePackageTitle
                }
              />
              {snapshot.packageVersionId &&
                snapshot.livePackagePublishedVersionId &&
                snapshot.packageVersionId !==
                  snapshot.livePackagePublishedVersionId && (
                  <p className={`text-xs ${TONE_TEXT.warning} py-1`}>
                    {say("The template has been republished since this group was created — its content may no longer match what this group's pilgrims actually booked. The frozen record on the left is still what governs this group.")}
                  </p>
                )}
              {can.viewFinance && (
                <>
                  <Line
                    label={say("Quad price")}
                    frozen={
                      snapshot.quadPrice === null
                        ? "Not priced"
                        : formatExactCurrency(
                            snapshot.quadPrice,
                            snapshot.currency,
                          )
                    }
                    live={
                      pricing.quadPrice === null
                        ? "Not priced"
                        : formatExactCurrency(
                            pricing.quadPrice,
                            pricing.currency,
                          )
                    }
                    drifted={pricing.priceSource === "OVERRIDDEN"}
                  />
                  <Line
                    label={say("Advance deposit")}
                    frozen={
                      snapshot.advanceDeposit === null
                        ? "Not set"
                        : formatExactCurrency(
                            snapshot.advanceDeposit,
                            snapshot.currency,
                          )
                    }
                    live={
                      pricing.advanceDeposit === null
                        ? "Not set"
                        : formatExactCurrency(
                            pricing.advanceDeposit,
                            pricing.currency,
                          )
                    }
                    drifted={
                      pricing.priceSource === "OVERRIDDEN" &&
                      pricing.advanceDeposit !== snapshot.advanceDeposit
                    }
                  />
                  {pricing.priceSource === "OVERRIDDEN" && (
                    <p className={`text-xs ${TONE_TEXT.warning} py-1`}>
                      This departure has been repriced since it was created —
                      the price shown under &quot;In this group&quot; is what it
                      sells at now, not the frozen snapshot.
                    </p>
                  )}
                </>
              )}
              <div className="flex items-center justify-between py-2 text-sm">
                <span className="text-muted-foreground">
                  {say("Inclusions / exclusions frozen for this group")}
                </span>
                <span className="text-foreground tabular-nums">
                  {snapshot.inclusions.length} / {snapshot.exclusions.length}
                </span>
              </div>
              <Line
                label={say("Itinerary days copied")}
                frozen={`${snapshot.itinerary.length} days`}
                live={td("daysOnGroup", { count: group.durationDays })}
                drifted={
                  snapshot.itinerary.length > 0 &&
                  snapshot.itinerary.length !== group.durationDays
                }
              />
            </div>
          </div>

          <Separator />

          <div>
            <p className={`${UI_TEXT.label} mb-1`}>
              {say("Execution against the copy")}
            </p>
            <div className="divide-y divide-border/30">
              <Line
                label={say("Accommodation blocks copied")}
                frozen={td("blocksNights", { blocks: accommodations.length, nights })}
                live={td("confirmedOfHotels", { done: confirmedHotels, total: accommodations.length })}
                drifted={confirmedHotels < accommodations.length}
              />
              <Line
                label={say("Transport routes copied")}
                frozen={td("routes", { count: transports.length })}
                live={td("confirmedOfTransport", { done: confirmedTransport, total: transports.length })}
                drifted={confirmedTransport < transports.length}
              />
              <Line
                label={say("Readiness checklist copied")}
                frozen={td("requirements", { count: readinessItems.length })}
                live={td("completeReady", { count: completedReadiness, score: group.readinessScore })}
                drifted={completedReadiness < readinessItems.length}
              />
              <Line
                label={say("Capacity at creation")}
                frozen={`${group.capacity} seats`}
                live={td("bookedAvailable", { booked: group.bookedSeats, available: group.availableSeats })}
              />
            </div>
          </div>

          {snapshot.inclusions.length > 0 && (
            <>
              <Separator />
              <div className={UI_STACK.sm}>
                <p className={UI_TEXT.label}>
                  {say("Inclusions frozen for this group")}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {snapshot.inclusions.map((inclusion) => (
                    <Badge
                      key={inclusion}
                      variant="outline"
                      className={UI_TEXT.micro}
                    >
                      {inclusion}
                    </Badge>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>

        <div className="flex justify-end">
          <Button onClick={onClose}>{say("Close")}</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default TemplateComparisonDialog;
