"use client";

import { useDataLabel } from "@/lib/i18n/use-data-label";
import { packageById, pricePerPerson } from "@/lib/data/leads/leads";
import { TrendingUp, Users } from "lucide-react";
import React from "react";

import type {
  LeadJourneyType,
  LeadPackageRow,
  LeadRoomPreference,
} from "../../types";
import {
  JOURNEY_TYPE_LABELS,
  ROOM_PREFERENCE_LABELS,
  formatCurrencyLKR,
  partySizeLabel,
} from "../../utils";
import { TONE_CLASS, TONE_STAT_CARD, TONE_TEXT } from "@/lib/ui/tone";
import { cn } from "@/lib/utils";
import { Card } from "@/components/ui/card";
import { UI_ICON, UI_ROW, UI_TEXT } from "@/design-tokens";

interface OpportunityPreviewCardProps {
  packages: LeadPackageRow[];
  journeyType: LeadJourneyType;
  packageId: string | null;
  roomPreference: LeadRoomPreference;
  adults: number;
  childrenCount: number;
}

/**
 * Live estimate of what the enquiry is worth, using the same
 * `pricePerPerson` the created lead will be valued with — so the number the
 * operator sees here is the number that lands in the table.
 */
export default function OpportunityPreviewCard({
  packages,
  journeyType,
  packageId,
  roomPreference,
  adults,
  childrenCount,
}: OpportunityPreviewCardProps) {
  const say = useDataLabel();
  const travellers = adults + childrenCount;
  if (travellers <= 0) return null;

  const unitPrice = pricePerPerson(
    { packages },
    packageId,
    journeyType,
    roomPreference,
  );
  const estimatedValue = unitPrice * travellers;
  const selected = packageById({ packages }, packageId);

  return (
    <Card
      className={cn(
        " mb-3 flex-row border-none p-3 text-xs text-foreground backdrop-blur-md flex items-center justify-between gap-3",
        TONE_STAT_CARD.success,
      )}
    >
      <div className="flex items-center gap-3 min-w-0">
        <div
          className={cn(
            "size-8 rounded-full flex items-center justify-center shrink-0",
            TONE_CLASS.success,
          )}
          aria-hidden
        >
          <TrendingUp className={UI_ICON.md} />
        </div>
        <div className="flex flex-col min-w-0">
          <div className={`${UI_ROW.default} min-w-0`}>
            <span
              className={cn(
                "text-xs font-semibold shrink-0",
                TONE_TEXT.success,
              )}
            >
              {say("Estimated opportunity")}
            </span>
            <span className={`${UI_TEXT.caption} truncate`}>
              (
              {selected
                ? `${selected.name} · ${ROOM_PREFERENCE_LABELS[roomPreference]}`
                : `${JOURNEY_TYPE_LABELS[journeyType]} baseline`}
              )
            </span>
          </div>
          <span className={`${UI_ROW.tight} ${UI_TEXT.meta} mt-0.5`}>
            <Users className={cn("size-3 shrink-0", TONE_TEXT.success)} />
            {travellers}{" "}{say("traveller")}{travellers === 1 ? "" : "s"} (
            {partySizeLabel(adults, childrenCount)}) ×{" "}
            {formatCurrencyLKR(unitPrice)}{say("/pax")}
          </span>
        </div>
      </div>

      <div className="flex flex-col items-end shrink-0">
        <span
          className={cn(
            "text-base font-extrabold tabular-nums",
            TONE_TEXT.success,
          )}
        >
          {formatCurrencyLKR(estimatedValue)}
        </span>
        <span
          className={cn(
            "text-[11px] font-medium",
            TONE_TEXT.success,
          )}
        >
          {say("Pipeline value")}
        </span>
      </div>
    </Card>
  );
}
