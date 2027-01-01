"use client";

import { useDataLabel } from "@/lib/i18n/use-data-label";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useResetOnOpen } from "@/hooks/use-reset-on-open";
import React, { useState } from "react";

import type {
  DepartureGroupManifestRow,
  DepartureGroupPackageSnapshot,
} from "../../../../types";
import {
  DeviationCommonFields,
  DeviationFormFooter,
  deviationConsequence,
  deviationFieldsCls,
  useDeviationCommonFields,
  useDeviationSubmit,
} from "./common";
import { InputGroupInput } from "@/components/ui/input-group";
import { UI_ROW, UI_STACK, UI_TEXT } from "@/design-tokens";

interface ItineraryOptOutDialogProps {
  row: DepartureGroupManifestRow | null;
  departureGroupId: string;
  itinerary: DepartureGroupPackageSnapshot["itinerary"];
  open: boolean;
  onClose: () => void;
  /** Render only the fields + footer, without an own Dialog wrapper, for use inside a master dialog. */
  embedded?: boolean;
}

const ItineraryOptOutDialog = ({
  row,
  departureGroupId,
  itinerary,
  open,
  onClose,
  embedded = false,
}: ItineraryOptOutDialogProps) => {
  const say = useDataLabel();
  const [itemIds, setItemIds] = useState<string[]>([]);
  const [reason, setReason] = useState("");

  const common = useDeviationCommonFields({ blocksDeparture: false });

  useResetOnOpen(open, row?.id ?? "", () => {
    setItemIds([]);
    setReason("");
    common.reset();
  });

  const detail =
    itemIds.length > 0
      ? {
          kind: "ITINERARY_OPT_OUT" as const,
          itineraryItemIds: itemIds,
          ...(reason ? { reason } : {}),
        }
      : null;

  const autoSummary = detail
    ? `Opts out of ${detail.itineraryItemIds.length} itinerary day${
        detail.itineraryItemIds.length === 1 ? "" : "s"
      }${detail.reason ? ` · ${detail.reason}` : ""}`
    : "";

  const { submit, isPending } = useDeviationSubmit({
    pilgrim: row,
    departureGroupId,
    deviationType: "ITINERARY_OPT_OUT",
    onClose,
  });

  if (!row) return null;

  const body = (
    <>
      <div className={deviationFieldsCls}>
        {itinerary.length > 0 ? (
          <div className={UI_STACK.card}>
            {itinerary.map((item) => (
              <label key={item.id} className={`${UI_ROW.default} ${UI_TEXT.body}`}>
                <Checkbox
                  checked={itemIds.includes(item.id)}
                  onCheckedChange={(checked) =>
                    setItemIds((prev) =>
                      checked
                        ? [...prev, item.id]
                        : prev.filter((id) => id !== item.id),
                    )
                  }
                />
                {say("Day")}{" "}{item.dayNumber}: {item.title} — {item.location}
              </label>
            ))}
          </div>
        ) : (
          <p className={UI_TEXT.meta}>
            {say("No itinerary items in this group's package.")}
          </p>
        )}
        <DeviationCommonFields
          common={common}
          autoSummary={autoSummary}
          notesLead={
            <InputGroupInput
              placeholder={say("Reason (optional)")}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          }
        />
      </div>

      <DeviationFormFooter
        embedded={embedded}
        onClose={onClose}
        onSubmit={() => submit(detail, common, autoSummary)}
        disabled={!detail || isPending}
        isPending={isPending}
        consequence={deviationConsequence(row, common, autoSummary)}
      />
    </>
  );

  if (embedded) return body;

  return (
    <Dialog open={open} busy={isPending} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="sm:max-w-xl! flex! max-h-[85vh] flex-col! overflow-hidden">
        <DialogHeader className="shrink-0">
          <DialogTitle>{say("Opt Out of Itinerary Day(s)")}</DialogTitle>
          <DialogDescription>{row.fullName}</DialogDescription>
        </DialogHeader>
        {body}
      </DialogContent>
    </Dialog>
  );
};

export default ItineraryOptOutDialog;
