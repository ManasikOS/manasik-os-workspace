"use client";

import { useTranslations } from "next-intl";
import { useDataLabel } from "@/lib/i18n/use-data-label";
import { Button } from "@/components/ui/button";
import { useDepartureCapabilities } from "@/app/(main)/departure-groups/capabilities-context";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import { type StaffRole } from "@/lib/access/departure-groups-access";
import { cancelBookingSchema } from "@/lib/validations/departure-groups";
import { useResetOnOpen } from "@/hooks/use-reset-on-open";
import { Loader2, TriangleAlert } from "lucide-react";
import React, { useState, useTransition } from "react";

import { cancelGroupBookingAction } from "../../actions";
import type {
  DepartureGroupBooking,
  DepartureGroupManifestRow,
} from "../../types";
import { formatExactCurrency } from "../../utils";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
  InputGroupTextarea,
} from "@/components/ui/input-group";
import { UI_DIALOG, UI_FEEDBACK, UI_ICON, UI_PANEL, UI_ROW, UI_STACK, UI_TEXT } from "@/design-tokens";

interface CancelBookingDialogProps {
  booking: DepartureGroupBooking | null;
  /** Travellers on this booking (manifest rows filtered by booking id). */
  travellers: DepartureGroupManifestRow[];
  role: StaffRole;
  currency?: string;
  open: boolean;
  onClose: () => void;
  /** Called only after something was saved, so callers can reload just then. */
  onSaved?: () => void;
}

/**
 * Cancels a booking and everyone on it.
 *
 * There is no un-cancel, so this asks for the booking reference to be typed —
 * the same bar `ConfirmActionDialog` sets for irreversible group actions — and a
 * reason, which is what makes the entry on the activity trail worth having. What
 * the cancellation will release is listed before the operator commits, and money
 * already collected has to be resolved one way or the other: refunded (marked
 * REFUND_PENDING for finance to pay out) or retained.
 */
const CancelBookingDialog = ({
  booking,
  travellers,
  role,
  currency = "LKR",
  open,
  onClose,
  onSaved,
}: CancelBookingDialogProps) => {
  const td = useTranslations("detail");
  const say = useDataLabel();
  const can = useDepartureCapabilities(role);
  const [isPending, startTransition] = useTransition();

  const [typedReference, setTypedReference] = useState("");
  const [reason, setReason] = useState("");
  const [refund, setRefund] = useState(String(booking?.amountPaid ?? 0));
  const [error, setError] = useState<string | null>(null);

  // The dialog stays mounted between opens (so it can animate), so the form
  // has to re-sync from `booking` each time it opens rather than only on
  // first mount.
  useResetOnOpen(open, booking?.id ?? "", () => {
    setTypedReference("");
    setReason("");
    setRefund(String(booking?.amountPaid ?? 0));
    setError(null);
  });

  const assignedRooms = travellers.filter((row) => row.roomId).length;
  const holdsSeats =
    booking?.bookingStatus !== "WAITLIST" &&
    booking?.bookingStatus !== "CANCELLED";
  const alreadyCancelled = booking?.bookingStatus === "CANCELLED";

  // A refund can only be committed by a role that may move money; everyone else
  // cancels and leaves the payout to finance.
  const canRefund = can.recordPayments && can.viewFinance;
  const collected = can.viewFinance ? (booking?.amountPaid ?? 0) : 0;
  const parsedRefund = Math.max(0, Math.round(Number(refund) || 0));
  const refundAmount = canRefund && collected > 0 ? parsedRefund : 0;
  const overRefunding = refundAmount > collected;

  const referenceMatches =
    typedReference.trim().toUpperCase() ===
    (booking?.bookingReference ?? "").toUpperCase();
  const reasonReady = reason.trim().length >= 3;

  const submit = () => {
    setError(null);

    if (!booking) return;

    if (!reasonReady) {
      setError(say("Give a reason for the cancellation."));
      return;
    }
    if (overRefunding) {
      setError(
        td("refundExceeds", { amount: formatExactCurrency(collected, currency) }),
      );
      return;
    }

    const payload = {
      bookingId: booking.id,
      departureGroupId: booking.departureGroupId,
      reason: reason.trim(),
      refundAmount: refundAmount > 0 ? refundAmount : undefined,
    };

    const check = cancelBookingSchema.safeParse(payload);
    if (!check.success) {
      setError(
        check.error.issues[0]?.message ?? say("That cancellation is not valid."),
      );
      return;
    }

    startTransition(async () => {
      const result = await cancelGroupBookingAction(payload);
      if (!result.ok) {
        setError(result.error);
        return;
      }

      const parts = [
        td("cancelledFor", { reference: result.bookingReference, count: result.travellerCount }),
      ];
      if (result.seatsReleased > 0) {
        parts.push(
          td("backInPool", { count: result.seatsReleased, available: result.availableSeats }),
        );
      }
      if (result.releasedRoomAssignments > 0) {
        parts.push(
          td("assignmentsReleased", { count: result.releasedRoomAssignments }),
        );
      }
      if (can.viewFinance && result.amountPaid > 0) {
        parts.push(
          result.refundAmount > 0
            ? td("markedRefund", { amount: formatExactCurrency(result.refundAmount, currency) })
            : td("retained", { amount: formatExactCurrency(result.amountPaid, currency) }),
        );
      }

      toast.add({
        title: say("Booking cancelled"),
        description: parts.join(" "),
      });
      onClose();
      onSaved?.();
    });
  };

  return (
    <Dialog open={open} busy={isPending} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className={UI_DIALOG.scrollingXl}>
        <DialogHeader>
          <DialogTitle>{say("Cancel this booking?")}</DialogTitle>
          <DialogDescription>
            {booking?.bookingReference} · {booking?.primaryContactName} ·{" "}
            {booking?.travellerCount}{" "}{say("traveller")}
            {booking?.travellerCount === 1 ? "" : "s"}
          </DialogDescription>
        </DialogHeader>

        {alreadyCancelled ? (
          <p className={UI_TEXT.bodyMuted}>
            {say("This booking is already cancelled.")}
          </p>
        ) : (
          <div className={`${UI_STACK.card} ${UI_DIALOG.scrollBody}`}>
            <ul className={`${UI_PANEL.summary} ${UI_STACK.xs} ${UI_TEXT.meta}`}>
              {holdsSeats ? (
                <li>
                  {booking?.travellerCount}{" "}{say("seat")}
                  {booking?.travellerCount === 1 ? "" : "s"}{" "}{say("return to the group's available pool and can be resold.")}
                </li>
              ) : (
                <li>
                  {say("This booking holds no seats, so the group's capacity is unchanged.")}
                </li>
              )}
              {assignedRooms > 0 && (
                <li>
                  {assignedRooms}{" "}{say("room assignment")}
                  {assignedRooms === 1 ? "" : "s"}{" "}{say("will be released, locked ones included.")}
                </li>
              )}
              <li>
                {say("Every traveller moves to")}{" "}<strong>{say("Cancelled")}</strong>{" "}{say("on seats and flights. Visa applications are left as they are — withdraw them with the visa team.")}
              </li>
              <li>{say("There is no un-cancel in the system.")}</li>
            </ul>

            {can.viewFinance && collected > 0 && (
              <div className={`${UI_PANEL.summary} ${UI_STACK.sm}`}>
                <div className={UI_ROW.split}>
                  <span className={UI_TEXT.bodyMuted}>
                    {say("Collected on this booking")}
                  </span>
                  <span className={`${UI_TEXT.emphasis} tabular-nums`}>
                    {formatExactCurrency(collected, currency)}
                  </span>
                </div>

                {canRefund ? (
                  <>
                    <div className={UI_STACK.field}>
                      <InputGroup>
                        <InputGroupAddon align={"block-start"}>
                          <InputGroupText>{" "}{say("Refund amount")}</InputGroupText>
                        </InputGroupAddon>
                        <InputGroupInput
                          type="number"
                          inputMode="numeric"
                          min={0}
                          max={collected}
                          value={refund}
                          onChange={(event) => {
                            setRefund(event.target.value);
                            setError(null);
                          }}
                          className="tabular-nums"
                        />
                      </InputGroup>
                      <div className={UI_ROW.default}>
                        <Button
                          variant="ghost"
                          size="xs"
                          onClick={() => setRefund(String(collected))}
                        >
                          {say("Full refund")}
                        </Button>
                        <Button
                          variant="ghost"
                          size="xs"
                          onClick={() => setRefund("0")}
                        >
                          {say("Retain everything")}
                        </Button>
                      </div>
                    </div>
                    <p className={UI_TEXT.caption}>
                      {refundAmount > 0
                        ? td("refundPendingNote", { amount: formatExactCurrency(refundAmount, currency) })
                        : say("Nothing is marked for refund — the money collected stays with the agency as a cancellation charge.")}
                    </p>
                  </>
                ) : (
                  <p className={UI_TEXT.caption}>
                    {say("Your role cannot commit a refund. The booking is cancelled with the money left as collected, for finance to resolve.")}
                  </p>
                )}
              </div>
            )}

            <div className={UI_STACK.field}>
              <InputGroup>
                <InputGroupAddon align={"block-start"}>
                  <InputGroupText>
                    {" "}
                    {say("Reason")}{" "}<span className="text-destructive">*</span>
                  </InputGroupText>
                </InputGroupAddon>
                <InputGroupTextarea
                  value={reason}
                  onChange={(event) => {
                    setReason(event.target.value);
                    setError(null);
                  }}
                  placeholder={say("Family withdrew, visa rejected, duplicate booking…")}
                  rows={2}
                  autoFocus
                />
              </InputGroup>
            </div>

            <InputGroup>
              <InputGroupAddon align={"block-start"}>
                <InputGroupText>
                  {" "}
                  {say("Type")}{" "}
                  <span className="tabular-nums">
                    {booking?.bookingReference}
                  </span>{" "}
                  {say("to confirm")}
                </InputGroupText>
              </InputGroupAddon>
              <InputGroupInput
                id="confirm-booking-reference"
                value={typedReference}
                onChange={(event) => setTypedReference(event.target.value)}
                placeholder={booking?.bookingReference}
                autoComplete="off"
              />
            </InputGroup>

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
            {say("Keep Booking")}
          </Button>
          <Button
            variant="destructive"
            disabled={
              isPending ||
              !booking ||
              alreadyCancelled ||
              !referenceMatches ||
              !reasonReady ||
              overRefunding
            }
            onClick={submit}
          >
            {isPending && <Loader2 className="animate-spin" />}
            {say("Cancel Booking")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default CancelBookingDialog;
