"use client";

import { useDataLabel } from "@/lib/i18n/use-data-label";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
} from "@/components/ui/input-group";
import { toast } from "@/components/ui/toast";
import { transportReferenceSchema } from "@/lib/validations/departure-groups";
import { useResetOnOpen } from "@/hooks/use-reset-on-open";
import { Loader2, TriangleAlert } from "lucide-react";
import React, { useState, useTransition } from "react";

import { setTransportReferenceAction } from "../../actions";
import type { DepartureGroupTransport } from "../../types";
import { UI_DIALOG, UI_FEEDBACK, UI_ICON, UI_STACK } from "@/design-tokens";

interface TransportReferenceDialogProps {
  transport: DepartureGroupTransport | null;
  departureGroupId: string;
  open: boolean;
  onClose: () => void;
}

/** Sets a transport route's booking reference ("Add Reference"). */
const TransportReferenceDialog = ({
  transport,
  departureGroupId,
  open,
  onClose,
}: TransportReferenceDialogProps) => {
  const say = useDataLabel();
  const [isPending, startTransition] = useTransition();
  const [bookingReference, setBookingReference] = useState(
    transport?.bookingReference ?? "",
  );
  const [error, setError] = useState<string | null>(null);

  useResetOnOpen(open, transport?.id ?? "", () => {
    setBookingReference(transport?.bookingReference ?? "");
    setError(null);
  });

  const submit = () => {
    setError(null);

    const payload = {
      id: transport?.id ?? "",
      departureGroupId,
      bookingReference: bookingReference.trim(),
    };

    const check = transportReferenceSchema.safeParse(payload);
    if (!check.success) {
      setError(
        check.error.issues[0]?.message ?? say("That reference is not valid."),
      );
      return;
    }

    startTransition(async () => {
      const result = await setTransportReferenceAction(check.data);
      if (!result.ok) {
        setError(result.error);
        return;
      }

      toast.add({
        title: say("Booking reference saved"),
        description: result.routeLabel,
      });
      onClose();
    });
  };

  return (
    <Dialog open={open} busy={isPending} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className={UI_DIALOG.md}>
        <DialogHeader>
          <DialogTitle>{say("Add Booking Reference")}</DialogTitle>
          <DialogDescription>{transport?.routeLabel}</DialogDescription>
        </DialogHeader>

        <div className={UI_STACK.card}>
          <InputGroup>
            <InputGroupAddon align="block-start">
              <InputGroupText>
                {say("Booking reference")}{" "}<span className="text-destructive">*</span>
              </InputGroupText>
            </InputGroupAddon>
            <InputGroupInput
              value={bookingReference}
              onChange={(e) => setBookingReference(e.target.value)}
              placeholder="TRN-REF-0042"
              autoFocus
            />
          </InputGroup>

          {error && (
            <div className={UI_FEEDBACK.errorBanner}>
              <TriangleAlert className={UI_ICON.lead} />
              <span>{error}</span>
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {say("Cancel")}
          </Button>
          <Button disabled={isPending} onClick={submit}>
            {isPending && <Loader2 className="animate-spin" />}
            {say("Save Reference")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default TransportReferenceDialog;
