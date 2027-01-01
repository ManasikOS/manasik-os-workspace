"use client";

import { useTranslations } from "next-intl";
import { useDataLabel } from "@/lib/i18n/use-data-label";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { toast } from "@/components/ui/toast";
import { CheckCircle2, Loader2, PackageCheck } from "lucide-react";
import React, { useEffect, useState } from "react";

import {
  convertLeadToBookingAction,
  previewLeadConversionAction,
  type ConversionPriceResult,
} from "../actions";
import type { LeadListItem } from "../types";
import { formatExactLKR, ROOM_PREFERENCE_LABELS } from "../utils";
import { TONE_TEXT } from "@/lib/ui/tone";
import { cn } from "@/lib/utils";
import { UI_DIALOG, UI_ICON, UI_ROW, UI_TEXT } from "@/design-tokens";

interface ConvertToBookingDialogProps {
  lead: LeadListItem | null;
  onClose: () => void;
  onConverted: (bookingReference: string) => void;
}


/**
 * "Ready to create booking" — shown only once a lead has selected a group.
 * Delegates the actual seat hold, pilgrim placeholders and document/payment
 * copying to `createGroupBooking` via the `convertLeadToBookingAction` Server
 * Action; this dialog just confirms the numbers and shows the outcome.
 */
const ConvertToBookingDialog = ({
  lead,
  onClose,
  onConverted,
}: ConvertToBookingDialogProps) => {
  if (!lead || !lead.selectedDepartureGroupId) return null;
  return (
    <ConvertForm
      key={lead.id}
      lead={lead}
      onClose={onClose}
      onConverted={onConverted}
    />
  );
};

function ConvertForm({
  lead,
  onClose,
  onConverted,
}: {
  lead: LeadListItem;
  onClose: () => void;
  onConverted: (bookingReference: string) => void;
}) {
  const say = useDataLabel();
  const tMore = useTranslations("leads.more");
  const [converting, setConverting] = useState(false);

  const [price, setPrice] = useState<ConversionPriceResult | null>(null);
  const groupId = lead.selectedDepartureGroupId!;

  useEffect(() => {
    let cancelled = false;
    previewLeadConversionAction({ leadId: lead.id, departureGroupId: groupId })
      .then((result) => {
        if (!cancelled) setPrice(result);
      })
      .catch(() => {
        if (!cancelled) setPrice({ ok: false, error: "The price could not be loaded." });
      });
    return () => {
      cancelled = true;
    };
  }, [lead.id, groupId]);

  const roomType =
    lead.roomPreference === "UNDECIDED" ? "TRIPLE" : lead.roomPreference;

  const confirm = async () => {
    if (!price?.ok) return;
    setConverting(true);
    const result = await convertLeadToBookingAction({
      leadId: lead.id,
      departureGroupId: groupId,
      primaryContactName: lead.name,
      primaryContactPhone: lead.mobileRaw,
      adults: lead.adults,
      children: lead.children,
      roomOccupancyPreference: roomType,
      expectedTotalLkr: price.totalLkr,
    });
    setConverting(false);

    if (!result.ok) {
      toast.add({
        title: say("Could not create booking"),
        description: result.error,
      });
      return;
    }

    toast.add({
      title: say("Booking created"),
      description: tMore("seatsHeld", { reference: result.bookingReference ?? "", count: lead.partySize }),
    });
    onConverted(result.bookingReference ?? "");
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className={UI_DIALOG.md}>
        <DialogHeader>
          <DialogTitle className={UI_ROW.default}>
            <PackageCheck className={`${UI_ICON.md} text-primary`} />{" "}{say("Ready to create booking")}
          </DialogTitle>
          <DialogDescription>
            {lead.name} · {lead.reference}
          </DialogDescription>
        </DialogHeader>

        <Card className="p-3 gap-2">
          <div className={`${UI_ROW.between} text-sm`}>
            <span className="text-muted-foreground">{say("Traveller count")}</span>
            <span className="font-medium text-foreground">
              {lead.partySize}
            </span>
          </div>
          <div className={`${UI_ROW.between} text-sm`}>
            <span className="text-muted-foreground">{say("Room preference")}</span>
            <span className="font-medium text-foreground">
              {say(ROOM_PREFERENCE_LABELS[lead.roomPreference])}
            </span>
          </div>
          <div className={`${UI_ROW.between} text-sm pt-2 border-t border-border/40`}>
            <span className="text-muted-foreground">{say("Total")}</span>
            <span className="font-bold text-foreground tabular-nums">
              {price?.ok ? formatExactLKR(price.totalLkr) : "—"}
            </span>
          </div>
          <div
            className={cn(
              "flex items-center justify-between text-sm",
              TONE_TEXT.success,
            )}
          >
            <span>{say("Deposit due")}</span>
            <span className="font-semibold tabular-nums">
              {price?.ok ? formatExactLKR(price.depositLkr) : "—"}
            </span>
          </div>
        </Card>

        {price?.ok && price.quoteReference && (
          <p className={UI_TEXT.meta}>
            {say("Price taken from accepted quote")}{" "}{price.quoteReference}.
          </p>
        )}
        {price && !price.ok && (
          <p className={UI_TEXT.error}>{price.error}</p>
        )}

        <DialogFooter>
          <Button
            variant="outline"
            onClick={onClose}
            disabled={converting}
          >
            {say("Cancel")}
          </Button>
          <Button
            onClick={confirm}
            disabled={converting || !price?.ok}
          >
            {converting ? (
              <Loader2 className="animate-spin" />
            ) : (
              <CheckCircle2 />
            )}
            {say("Create Booking & Hold")}{" "}{lead.partySize}{" "}{say("Seat")}
            {lead.partySize === 1 ? "" : "s"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default ConvertToBookingDialog;
