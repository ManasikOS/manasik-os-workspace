"use client";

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
        title: "Could not create booking",
        description: result.error,
      });
      return;
    }

    toast.add({
      title: "Booking created",
      description: `${result.bookingReference} · ${lead.partySize} seat${lead.partySize === 1 ? "" : "s"} held`,
    });
    onConverted(result.bookingReference ?? "");
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <PackageCheck className="size-4 text-primary" /> Ready to create
            booking
          </DialogTitle>
          <DialogDescription>
            {lead.name} · {lead.reference}
          </DialogDescription>
        </DialogHeader>

        <Card className="p-3 gap-2">
          <div className="flex items-center justify-between text-sm">
            <span className="text-muted-foreground">Traveller count</span>
            <span className="font-medium text-foreground">
              {lead.partySize}
            </span>
          </div>
          <div className="flex items-center justify-between text-sm">
            <span className="text-muted-foreground">Room preference</span>
            <span className="font-medium text-foreground">
              {ROOM_PREFERENCE_LABELS[lead.roomPreference]}
            </span>
          </div>
          <div className="flex items-center justify-between text-sm pt-2 border-t border-border/40">
            <span className="text-muted-foreground">Total</span>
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
            <span>Deposit due</span>
            <span className="font-semibold tabular-nums">
              {price?.ok ? formatExactLKR(price.depositLkr) : "—"}
            </span>
          </div>
        </Card>

        {price?.ok && price.quoteReference && (
          <p className="text-xs text-muted-foreground">
            Price taken from accepted quote {price.quoteReference}.
          </p>
        )}
        {price && !price.ok && (
          <p className="text-xs text-destructive">{price.error}</p>
        )}

        <DialogFooter className="gap-2 border-t pt-3 border-border/40">
          <Button
            variant="outline"
            onClick={onClose}
            className="text-xs font-semibold"
            disabled={converting}
          >
            Cancel
          </Button>
          <Button
            onClick={confirm}
            disabled={converting || !price?.ok}
            className="text-xs font-semibold"
          >
            {converting ? (
              <Loader2 className="animate-spin" />
            ) : (
              <CheckCircle2 />
            )}
            Create Booking &amp; Hold {lead.partySize} Seat
            {lead.partySize === 1 ? "" : "s"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default ConvertToBookingDialog;
