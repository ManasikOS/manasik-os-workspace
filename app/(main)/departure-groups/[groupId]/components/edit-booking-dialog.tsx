"use client";

import { useTranslations } from "next-intl";
import { useDataLabel } from "@/lib/i18n/use-data-label";
import { PhoneInput } from "@/components/ui/phone-input";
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
import { editBookingSchema } from "@/lib/validations/departure-groups";
import { useResetOnOpen } from "@/hooks/use-reset-on-open";
import { Loader2, TriangleAlert } from "lucide-react";
import React, { useState, useTransition } from "react";

import { updateBookingContactAction } from "../../actions";
import type { DepartureGroupBooking } from "../../types";
import { UI_FEEDBACK, UI_ICON, UI_STACK, UI_TEXT } from "@/design-tokens";

interface EditBookingDialogProps {
  booking: DepartureGroupBooking | null;
  open: boolean;
  onClose: () => void;
  /** Called only after something was saved, so callers can reload just then. */
  onSaved?: () => void;
}

/**
 * Corrects a booking's primary contact name and phone.
 *
 * Deliberately narrow: everything else about a booking already has its own
 * dedicated flow — occupancy tier and pricing through "Customise Traveller",
 * money through "Record Payment", the booking's whole existence through
 * "Move to Another Group" and "Cancel Booking" — so this only ever touches
 * the two fields typed once at "Add Booking" time that had no way back to
 * fix a typo.
 */
const EditBookingDialog = ({
  booking,
  open,
  onClose,
  onSaved,
}: EditBookingDialogProps) => {
  const td = useTranslations("detail");
  const say = useDataLabel();
  const [isPending, startTransition] = useTransition();

  const [primaryContactName, setPrimaryContactName] = useState("");
  const [primaryContactPhone, setPrimaryContactPhone] = useState("");
  const [error, setError] = useState<string | null>(null);

  // The dialog stays mounted between opens, so the form has to re-sync from
  // `booking` each time it opens rather than only on first mount.
  useResetOnOpen(open, booking?.id ?? "", () => {
    setPrimaryContactName(booking?.primaryContactName ?? "");
    setPrimaryContactPhone(booking?.primaryContactPhone ?? "");
    setError(null);
  });

  const alreadyCancelled = booking?.bookingStatus === "CANCELLED";
  const unchanged =
    primaryContactName.trim() === (booking?.primaryContactName ?? "") &&
    primaryContactPhone.trim() === (booking?.primaryContactPhone ?? "");

  const submit = () => {
    setError(null);
    if (!booking) return;

    const payload = {
      bookingId: booking.id,
      departureGroupId: booking.departureGroupId,
      primaryContactName: primaryContactName.trim(),
      primaryContactPhone: primaryContactPhone.trim(),
    };

    const check = editBookingSchema.safeParse(payload);
    if (!check.success) {
      setError(check.error.issues[0]?.message ?? say("Check the highlighted fields."));
      return;
    }

    startTransition(async () => {
      const result = await updateBookingContactAction(payload);
      if (!result.ok) {
        setError(result.error);
        return;
      }

      toast.add({
        title: say("Booking updated"),
        description: td("nowShows", { reference: result.bookingReference, name: result.primaryContactName, phone: result.primaryContactPhone }),
      });
      onClose();
      onSaved?.();
    });
  };

  return (
    <Dialog open={open} busy={isPending} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="sm:max-w-md!">
        <DialogHeader>
          <DialogTitle>{say("Edit Booking")}</DialogTitle>
          <DialogDescription>
            {booking?.bookingReference} · {booking?.travellerCount}{" "}{say("traveller")}
            {booking?.travellerCount === 1 ? "" : "s"}
          </DialogDescription>
        </DialogHeader>

        {alreadyCancelled ? (
          <p className={UI_TEXT.bodyMuted}>
            {say("This booking has been cancelled and can no longer be edited.")}
          </p>
        ) : (
          <div className={UI_STACK.card}>
            <div className={UI_STACK.field}>
              <InputGroup>
                <InputGroupAddon align={"block-start"}>
                  <InputGroupText>{say("Primary contact name")}</InputGroupText>
                </InputGroupAddon>
                <InputGroupInput
                  value={primaryContactName}
                  onChange={(event) => {
                    setPrimaryContactName(event.target.value);
                    setError(null);
                  }}
                  placeholder={say("Full name")}
                  autoFocus
                />
              </InputGroup>
            </div>

            <div className={UI_STACK.field}>
              <InputGroup>
                <InputGroupAddon align={"block-start"}>
                  <InputGroupText>{say("Primary contact phone")}</InputGroupText>
                </InputGroupAddon>
                <PhoneInput
                  value={primaryContactPhone}
                  onChange={(event) => {
                    setPrimaryContactPhone(event.target.value);
                    setError(null);
                  }}
                  placeholder="+94 7X XXX XXXX"
                />
              </InputGroup>
            </div>

            <p className={UI_TEXT.caption}>
              {say("Occupancy tier, pricing and travellers are changed from Customise Traveller, Record Payment and Move to Another Group — this only fixes the contact details on file for this booking.")}
            </p>

            {error && (
              <div className={UI_FEEDBACK.errorBanner}>
                <TriangleAlert className={UI_ICON.lead} />
                <span>{error}</span>
              </div>
            )}
          </div>
        )}

        <DialogFooter>
          <Button variant="ghost" onClick={onClose} disabled={isPending}>
            {say("Cancel")}
          </Button>
          {!alreadyCancelled && (
            <Button disabled={isPending || !booking || unchanged} onClick={submit}>
              {isPending && <Loader2 className="animate-spin" />}
              {say("Save Changes")}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default EditBookingDialog;
