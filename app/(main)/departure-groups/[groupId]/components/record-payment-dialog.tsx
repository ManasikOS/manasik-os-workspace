"use client";

import { useTranslations } from "next-intl";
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
import { SelectMenu } from "@/components/shared/form-field";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";
import { recordPaymentSchema } from "@/lib/validations/departure-groups";
import { useResetOnOpen } from "@/hooks/use-reset-on-open";
import { Loader2, TriangleAlert } from "lucide-react";
import React, { useState, useTransition } from "react";

import { recordBookingPaymentAction } from "../../actions";
import type { DepartureGroupBooking } from "../../types";
import { formatExactCurrency } from "../../utils";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
  InputGroupTextarea,
} from "@/components/ui/input-group";
import { CurrencyInput } from "@/components/ui/currency-input";
import { ButtonGroup } from "@/components/ui/button-group";
import { TONE_TEXT } from "@/lib/ui/tone";
import { UI_DIALOG, UI_FEEDBACK, UI_ICON, UI_PANEL, UI_ROW, UI_STACK, UI_TEXT } from "@/design-tokens";

type PaymentMethod = "CASH" | "BANK_TRANSFER" | "CARD" | "CHEQUE" | "ONLINE";

const METHOD_LABELS: Record<PaymentMethod, string> = {
  CASH: "Cash",
  BANK_TRANSFER: "Bank Transfer",
  CARD: "Card",
  CHEQUE: "Cheque",
  ONLINE: "Online",
};

const METHODS = Object.keys(METHOD_LABELS) as PaymentMethod[];

interface RecordPaymentDialogProps {
  booking: DepartureGroupBooking | null;
  currency?: string;
  open: boolean;
  onClose: () => void;
  /** Called only after something was saved, so callers can reload just then. */
  onSaved?: () => void;
}

/**
 * Records a payment (typically the deposit) against a booking. The amount is
 * capped at the outstanding balance, and the running "balance after this
 * payment" makes the effect obvious before the operator commits.
 */
const RecordPaymentDialog = ({
  booking,
  currency = "LKR",
  open,
  onClose,
  onSaved,
}: RecordPaymentDialogProps) => {
  const td = useTranslations("detail");
  const say = useDataLabel();
  const [isPending, startTransition] = useTransition();
  // Held as a number so a typed decimal survives round-tripping through the
  // currency input — parsing it back out of a string truncated the cents.
  const [amount, setAmount] = useState<number | "">("");
  const [method, setMethod] = useState<PaymentMethod>("CASH");
  const [referenceNumber, setReferenceNumber] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);

  // The dialog stays mounted between opens (so it can animate), so the form
  // has to reset each time it opens rather than only on first mount.
  useResetOnOpen(open, booking?.id ?? "", () => {
    setAmount("");
    setMethod("CASH");
    setReferenceNumber("");
    setNote("");
    setError(null);
  });

  const outstanding = booking?.outstandingBalance ?? 0;
  const parsedAmount = Math.max(0, Math.round((Number(amount) || 0) * 100) / 100);
  const balanceAfter = Math.max(outstanding - parsedAmount, 0);
  const overpaying = parsedAmount > outstanding;

  const submit = () => {
    setError(null);

    if (!booking) return;

    if (parsedAmount <= 0) {
      setError(say("Enter a payment amount greater than zero."));
      return;
    }
    if (overpaying) {
      setError(
        td("exceeds", { amount: formatExactCurrency(outstanding, currency) }),
      );
      return;
    }

    const payload = {
      bookingId: booking.id,
      departureGroupId: booking.departureGroupId,
      amount: parsedAmount,
      method,
      referenceNumber: referenceNumber.trim() || undefined,
      note: note.trim() || undefined,
    };

    const check = recordPaymentSchema.safeParse(payload);
    if (!check.success) {
      setError(check.error.issues[0]?.message ?? say("That payment is not valid."));
      return;
    }

    startTransition(async () => {
      const result = await recordBookingPaymentAction(check.data);
      if (!result.ok) {
        setError(result.error);
        return;
      }

      toast.add({
        title: result.pendingVerification
          ? say("Payment waiting for verification")
          : result.paidInFull ? say("Booking paid in full") : say("Payment recorded"),
        description: td("recordedFor", { amount: formatExactCurrency(parsedAmount, currency), reference: result.bookingReference, outstanding: formatExactCurrency(result.outstandingBalance, currency) }),
      });
      onClose();
      onSaved?.();
    });
  };

  return (
    <Dialog open={open} busy={isPending} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className={UI_DIALOG.xl}>
        <DialogHeader>
          <DialogTitle>{say("Record Payment")}</DialogTitle>
          <DialogDescription>
            {booking?.bookingReference} · {booking?.primaryContactName}
          </DialogDescription>
        </DialogHeader>

        <div className={`${UI_PANEL.summary} ${UI_ROW.split}`}>
          <span className={UI_TEXT.bodyMuted}>{say("Outstanding balance")}</span>
          <span
            className={cn(
              "text-sm font-semibold tabular-nums",
              outstanding > 0 ? "text-destructive" : TONE_TEXT.success,
            )}
          >
            {formatExactCurrency(outstanding, currency)}
          </span>
        </div>

        {outstanding <= 0 ? (
          <p className={UI_TEXT.bodyMuted}>
            {say("This booking is already paid in full — nothing to record.")}
          </p>
        ) : (
          <div className={UI_STACK.card}>
            <div className={UI_STACK.field}>
              <div className={UI_ROW.split}>
                <InputGroup>
                  <InputGroupAddon align={"block-start"}>
                    <InputGroupText>
                      {" "}
                      {say("Amount")}{" "}<span className="text-destructive">*</span>
                    </InputGroupText>
                  </InputGroupAddon>
                  <ButtonGroup className="w-full items-center gap-0">
                    <InputGroupInput
                      value={currency}
                      readOnly
                      className="flex-1"
                    />
                    <CurrencyInput
                      value={amount}
                      onValueChange={(val) => {
                        setAmount(val);
                        setError(null);
                      }}
                      placeholder={String(outstanding)}
                      className="tabular-nums flex-6"
                      autoFocus
                    />
                  </ButtonGroup>
                </InputGroup>
                <InputGroup>
                  <InputGroupAddon align={"block-start"}>
                    <InputGroupText>{say("Method")}</InputGroupText>
                  </InputGroupAddon>
                  <SelectMenu
                    label={say("Payment method")}
                    value={method}
                    options={METHODS.map((option) => ({
                      value: option,
                      label: say(METHOD_LABELS[option]),
                    }))}
                    onChange={(next) => setMethod(next as PaymentMethod)}
                  />
                </InputGroup>
              </div>
              <div className={UI_ROW.split}>
                <span className={UI_TEXT.meta}>
                  {say("Paid so far:")}{" "}{formatExactCurrency(booking?.amountPaid ?? 0, currency)}
                  {say("of")}
                  {formatExactCurrency(booking?.totalBookingValue ?? 0, currency)}
                </span>
                <Button
                  variant="ghost"
                  size="xs"
                  onClick={() => {
                    setAmount(outstanding);
                    setError(null);
                  }}
                >
                  {say("Full balance")}
                </Button>
              </div>
            </div>

            <div className={UI_STACK.field}>
              <InputGroup>
                <InputGroupAddon align={"block-start"}>
                  <InputGroupText>{say("Reference number")}</InputGroupText>
                </InputGroupAddon>
                <InputGroupInput
                  aria-label={say("Reference number")}
                  value={referenceNumber}
                  onChange={(e) => setReferenceNumber(e.target.value)}
                  placeholder={say("Receipt, bank or cheque number")}
                  maxLength={120}
                />
              </InputGroup>
              {!referenceNumber.trim() && (
                <p className={UI_TEXT.meta}>
                  {say("Without a reference number, Finance must verify this payment before the balance changes")}
                </p>
              )}
            </div>

            <InputGroup className="overflow-hidden">
              <InputGroupAddon align={"block-start"}>
                <InputGroupText>{" "}{say("Note (optional)")}</InputGroupText>
              </InputGroupAddon>
              <InputGroupTextarea
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder={say("Any context for Finance…")}
                rows={2}
                className="max-h-24 overflow-y-auto break-all"
              />
            </InputGroup>

            <div className={`${UI_PANEL.summary} ${UI_ROW.split}`}>
              <span className={UI_TEXT.bodyMuted}>
                {referenceNumber.trim() ? say("Balance after this payment") : say("Balance once verified")}
              </span>
              <span className={`${UI_TEXT.emphasis} tabular-nums`}>
                {formatExactCurrency(balanceAfter, currency)}
              </span>
            </div>

            {error && (
              <div role="alert" className={UI_FEEDBACK.errorBanner}>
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
          <Button
            disabled={
              isPending ||
              !booking ||
              outstanding <= 0 ||
              parsedAmount <= 0 ||
              overpaying
            }
            onClick={submit}
          >
            {isPending && <Loader2 className="animate-spin" />}
            {say("Record Payment")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default RecordPaymentDialog;
