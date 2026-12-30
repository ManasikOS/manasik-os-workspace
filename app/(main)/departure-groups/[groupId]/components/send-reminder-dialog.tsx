"use client";

import { useResetOnOpen } from "@/hooks/use-reset-on-open";
import { useDepartureCapabilities } from "@/app/(main)/departure-groups/capabilities-context";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { toast } from "@/components/ui/toast";
import { type StaffRole } from "@/lib/access/departure-groups-access";
import { cn } from "@/lib/utils";
import { bookingReminderSchema } from "@/lib/validations/departure-groups";
import {
  Check,
  Copy,
  Info,
  Loader2,
  Mail,
  MessageSquare,
  Send,
  TriangleAlert,
} from "lucide-react";
import React, { useMemo, useState, useTransition } from "react";

import { sendBookingReminderAction } from "../../actions";
import type {
  DepartureGroupBooking,
  DepartureGroupListItem,
  DepartureGroupManifestRow,
  GroupActivityLog,
} from "../../types";
import {
  formatDate,
  formatExactCurrency,
  relativeTimestamp,
} from "../../utils";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupText,
  InputGroupTextarea,
} from "@/components/ui/input-group";

import { displayActorName } from "@/lib/agent/identity";
import { UI_DIALOG, UI_FEEDBACK, UI_ICON, UI_PANEL, UI_ROW, UI_STACK, UI_TEXT } from "@/design-tokens";
export type ReminderKind = "PAYMENT" | "DOCUMENT";
type Channel = "WHATSAPP" | "SMS" | "EMAIL";

interface SendReminderDialogProps {
  /** Which reminder to compose. Null keeps the dialog closed. */
  kind: ReminderKind | null;
  booking: DepartureGroupBooking | null;
  /** Travellers on this booking (manifest rows filtered by booking id). */
  travellers: DepartureGroupManifestRow[];
  group: DepartureGroupListItem;
  /** The group's trail, read to show when this booking was last chased. */
  activity: GroupActivityLog[];
  role: StaffRole;
  currency?: string;
  open: boolean;
  onClose: () => void;
  /** Called only after something was saved, so callers can reload just then. */
  onSaved?: () => void;
}

const CHANNELS: { value: Channel; label: string; icon: React.ReactNode }[] = [
  {
    value: "WHATSAPP",
    label: "WhatsApp",
    icon: <MessageSquare className={UI_ICON.sm} />,
  },
  { value: "SMS", label: "SMS", icon: <Send className={UI_ICON.sm} /> },
  { value: "EMAIL", label: "Email", icon: <Mail className={UI_ICON.sm} /> },
];

const ACTION_TYPE: Record<ReminderKind, string> = {
  PAYMENT: "PAYMENT_REMINDER_SENT",
  DOCUMENT: "DOCUMENT_REMINDER_SENT",
};

/**
 * Composes a payment or document reminder draft for a booking.
 *
 * Nothing is transmitted: no messaging gateway is wired into this codebase, so
 * the dialog is honest about it — the draft is the operator's to send, and what
 * the system keeps is the record that the family was chased, on which date,
 * through which channel. That record is what the "last chased" line above the
 * draft reads back, so the next person does not chase them twice in a day.
 */
const SendReminderDialog = ({
  kind,
  booking,
  travellers,
  group,
  activity,
  role,
  currency = "LKR",
  open,
  onClose,
  onSaved,
}: SendReminderDialogProps) => {
  const can = useDepartureCapabilities(role);
  const [isPending, startTransition] = useTransition();

  const [channel, setChannel] = useState<Channel>("WHATSAPP");
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const outstandingTravellers = useMemo(
    () =>
      travellers.filter(
        (row) => row.documentsCompleted < row.documentsRequired,
      ),
    [travellers],
  );

  /** The draft the operator starts from; their edits are kept from then on. */
  const draft = useMemo(() => {
    if (!booking || !kind) return "";

    const opening = `السلام عليكم ورحمة الله وبركاته ${booking.primaryContactName},\n\nA gentle reminder from Royal Fathima Travels regarding your booking ${booking.bookingReference} for ${group.groupName}, departing ${formatDate(group.departureDate)}.`;

    if (kind === "PAYMENT") {
      const amount = can.viewFinance
        ? ` An amount of ${formatExactCurrency(booking.outstandingBalance, currency)} is still outstanding${
            booking.nextDueAt ? `, due by ${formatDate(booking.nextDueAt)}` : ""
          }.`
        : " There is still a balance outstanding on your booking.";
      return `${opening}\n\n${amount} Please contact us to arrange your payment so your seats stay confirmed. \nجزاك الله خيرا`;
    }

    const lines = outstandingTravellers
      .map(
        (row) =>
          `- ${row.fullName}: ${row.documentsCompleted} of ${row.documentsRequired} documents received`,
      )
      .join("\n");
    return `${opening} \n\n The following documents are still needed:\n${lines}\n\nPlease send the remaining documents so we can proceed with the visa applications.\nجزاك الله خيرا`;
  }, [booking, kind, group, can.viewFinance, currency, outstandingTravellers]);

  const [message, setMessage] = useState(draft);
  // The dialog stays mounted between opens (so it can animate), so `touched`
  // is reset on each open below — the draft is the starting value exactly
  // once per booking/kind, and the operator's edits aren't overwritten
  // while the dialog is open.
  const [touched, setTouched] = useState(false);
  const body = touched ? message : draft;

  // Keyed on booking *and* kind: the same dialog composes both the payment and
  // the document chase, and switching kind has to redraft the message.
  useResetOnOpen(open, `${booking?.id ?? ""}:${kind ?? ""}`, () => {
    setChannel("WHATSAPP");
    setCopied(false);
    setError(null);
    setMessage(draft);
    setTouched(false);
  });

  const lastReminder = useMemo(() => {
    if (!booking || !kind) return null;
    return (
      activity.find(
        (entry) =>
          entry.actionType === ACTION_TYPE[kind] &&
          entry.entityId === booking.id,
      ) ?? null
    );
  }, [activity, booking, kind]);

  const isPayment = kind === "PAYMENT";
  // Finance figures are zeroed upstream for roles without access, so "nothing
  // to chase" can only be asserted for a role that can actually see the balance.
  const nothingToChase = isPayment
    ? can.viewFinance && (booking?.outstandingBalance ?? 0) <= 0
    : travellers.length > 0 && outstandingTravellers.length === 0;

  const copyDraft = async () => {
    try {
      await navigator.clipboard.writeText(body);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("Could not reach the clipboard — select the draft and copy it.");
    }
  };

  const submit = () => {
    setError(null);

    if (!booking || !kind) return;

    const payload = {
      bookingId: booking.id,
      departureGroupId: booking.departureGroupId,
      kind,
      channel,
      message: body.trim(),
      recipientName: booking.primaryContactName,
      recipientPhone: booking.primaryContactPhone,
    };

    const check = bookingReminderSchema.safeParse(payload);
    if (!check.success) {
      setError(check.error.issues[0]?.message ?? "That reminder is not valid.");
      return;
    }

    startTransition(async () => {
      const result = await sendBookingReminderAction(payload);
      if (!result.ok) {
        setError(result.error);
        return;
      }

      toast.add({
        title: isPayment
          ? "Payment reminder draft saved"
          : "Document reminder draft saved",
        description: `${result.bookingReference}: ${
          CHANNELS.find((entry) => entry.value === result.channel)?.label ??
          result.channel
        } draft saved for ${result.recipientName} (${
          result.recipientPhone
        }). Nothing was sent: copy it and send it from your own device.`,
      });
      onClose();
      onSaved?.();
    });
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className={UI_DIALOG.scrollingLg}>
        <DialogHeader>
          <DialogTitle>
            {isPayment ? "Payment reminder draft" : "Document reminder draft"}
          </DialogTitle>
          <DialogDescription>
            {booking?.bookingReference} · {booking?.primaryContactName} ·{" "}
            {booking?.primaryContactPhone}
          </DialogDescription>
        </DialogHeader>

        <div className={`${UI_STACK.card} ${UI_DIALOG.scrollBody}`}>
          {nothingToChase ? (
            <p className={UI_TEXT.bodyMuted}>
              {isPayment
                ? "This booking is paid in full — there is nothing to chase."
                : "Every traveller on this booking has completed their documents."}
            </p>
          ) : (
            <>
              <div className={`${UI_PANEL.summary} ${UI_STACK.xs}`}>
                {isPayment ? (
                  can.viewFinance &&
                  booking && (
                    <div className={UI_ROW.split}>
                      <span className={UI_TEXT.meta}>
                        Outstanding balance
                      </span>
                      <span className="text-xs font-semibold tabular-nums text-destructive">
                        {formatExactCurrency(
                          booking.outstandingBalance,
                          currency,
                        )}
                      </span>
                    </div>
                  )
                ) : (
                  <div className={UI_ROW.split}>
                    <span className={UI_TEXT.meta}>
                      Travellers with documents outstanding
                    </span>
                    <span className={`${UI_TEXT.number} font-semibold`}>
                      {outstandingTravellers.length} of {travellers.length}
                    </span>
                  </div>
                )}
                <div className={UI_ROW.split}>
                  <span className={UI_TEXT.meta}>
                    Last {isPayment ? "payment" : "document"} draft saved
                  </span>
                  <span className={UI_TEXT.label}>
                    {lastReminder
                      ? `${relativeTimestamp(lastReminder.createdAt)} by ${displayActorName(lastReminder.actorName)}`
                      : "Never"}
                  </span>
                </div>
              </div>

              <div className={UI_STACK.field}>
                <span className={UI_TEXT.labelMuted}>Channel</span>
                <div className="grid grid-cols-3 gap-2" role="group" aria-label="Channel">
                  {CHANNELS.map((entry) => (
                    <Button
                      key={entry.value}
                      type="button"
                      variant="outline_without_border"
                      aria-pressed={channel === entry.value}
                      onClick={() => setChannel(entry.value)}
                      className={cn(
                        channel === entry.value && "bg-primary/10! text-primary!",
                      )}
                    >
                      {entry.icon}
                      {entry.label}
                    </Button>
                  ))}
                </div>
              </div>

              <div className={UI_STACK.field}>
                <InputGroup>
                  <InputGroupAddon
                    align={"block-start"}
                    className="justify-between flex w-full flex-row"
                  >
                    <InputGroupText className="justify-between w-full">
                      <p>Message</p>
                      <Button
                        type="button"
                        variant="ghost"
                        size="xs"
                        onClick={copyDraft}
                      >
                        {copied ? <Check /> : <Copy />}
                        {copied ? "Copied" : "Copy draft"}
                      </Button>
                    </InputGroupText>
                  </InputGroupAddon>
                  <InputGroupTextarea
                    value={body}
                    onChange={(event) => {
                      setTouched(true);
                      setMessage(event.target.value);
                      setError(null);
                    }}
                    rows={7}
                    className="text-xs"
                  />
                </InputGroup>
              </div>

              <div className={UI_PANEL.note}>
                <Info className={UI_ICON.lead} />
                <span>
                  Saving does not send anything. Copy the draft and send it from
                  your own{" "}
                  {CHANNELS.find((entry) => entry.value === channel)?.label}. The
                  saved draft is recorded on this group&apos;s activity trail.
                </span>
              </div>
            </>
          )}

          {error && (
            <div className={UI_FEEDBACK.errorBanner}>
              <TriangleAlert className={UI_ICON.lead} />
              <span>{error}</span>
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            disabled={isPending || nothingToChase || body.trim().length < 10}
            onClick={submit}
          >
            {isPending && <Loader2 className="animate-spin" />}
            Save reminder draft
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default SendReminderDialog;
