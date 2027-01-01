"use client";

import { useLocale } from "next-intl";
import { useTranslations } from "next-intl";
import { useDataLabel } from "@/lib/i18n/use-data-label";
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
  formatLedgerAmount,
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
 * Marks a run as right-to-left in plain text (Unicode RLI ... PDI). The draft
 * lives in a textarea and is pasted into other apps, so markup cannot carry it.
 */
const rtl = (text: string) => `\u2067${text}\u2069`;

const GREETING = rtl("السلام عليكم ورحمة الله وبركاته");
const CLOSING = rtl("جزاك الله خيرا");

/** How the note tells the operator to send the draft, per channel. */
const SEND_FROM: Record<Channel, string> = {
  WHATSAPP: "from WhatsApp",
  SMS: "as an SMS from your phone",
  EMAIL: "from your email",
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
  kind: kindProp,
  booking: bookingProp,
  travellers: travellersProp,
  group,
  activity,
  role,
  currency = "LKR",
  open,
  onClose,
  onSaved,
}: SendReminderDialogProps) => {
  const locale = useLocale();
  const td = useTranslations("detail");
  const say = useDataLabel();
  const can = useDepartureCapabilities(role);
  const [isPending, startTransition] = useTransition();

  const [channel, setChannel] = useState<Channel>("WHATSAPP");
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Callers clear the booking and kind in the same render that closes the
  // dialog, so hold on to what was on screen until it has animated out.
  const live = {
    kind: kindProp,
    booking: bookingProp,
    travellers: travellersProp,
  };
  const [held, setHeld] = useState(live);
  // Rows are compared one by one: callers build a new array on every render.
  if (
    open &&
    (held.kind !== kindProp ||
      held.booking !== bookingProp ||
      held.travellers.length !== travellersProp.length ||
      held.travellers.some((row, index) => row !== travellersProp[index]))
  ) {
    setHeld(live);
  }
  const { kind, booking, travellers } = open ? live : held;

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

    const opening = `${GREETING} ${booking.primaryContactName},\n\nA gentle reminder from Royal Fathima Travels regarding your booking ${booking.bookingReference} for ${group.groupName}, departing ${formatDate(group.departureDate, locale)}.`;

    if (kind === "PAYMENT") {
      const amount = can.viewFinance
        ? `An amount of ${formatLedgerAmount(booking.outstandingBalance, currency)} is still outstanding${
            booking.nextDueAt ? `, due by ${formatDate(booking.nextDueAt, locale)}` : ""
          }.`
        : "There is still a balance outstanding on your booking.";
      return `${opening}\n\n${amount} Please contact us to arrange your payment so your seats stay confirmed.\n\n${CLOSING}`;
    }

    const lines = outstandingTravellers
      .map(
        (row) =>
          `- ${row.fullName}: ${row.documentsCompleted} of ${row.documentsRequired} documents received`,
      )
      .join("\n");
    return `${opening}\n\nThe following documents are still needed:\n${lines}\n\nPlease send the remaining documents so we can proceed with the visa applications.\n\n${CLOSING}`;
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
      setError(say("Could not reach the clipboard — select the draft and copy it."));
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
      setError(check.error.issues[0]?.message ?? say("That reminder is not valid."));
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
          ? say("Payment reminder draft saved")
          : say("Document reminder draft saved"),
        description: td("draftSavedFor", { reference: result.bookingReference, channel: say(CHANNELS.find((entry) => entry.value === result.channel)?.label ?? result.channel), name: result.recipientName, phone: result.recipientPhone }),
      });
      onClose();
      onSaved?.();
    });
  };

  return (
    <Dialog open={open} busy={isPending} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className={UI_DIALOG.scrollingLg}>
        <DialogHeader>
          <DialogTitle>
            {isPayment ? say("Payment reminder draft") : say("Document reminder draft")}
          </DialogTitle>
          <DialogDescription>
            {booking?.bookingReference} · {booking?.primaryContactName} ·{" "}
            {booking?.primaryContactPhone}
          </DialogDescription>
        </DialogHeader>

        <div className={`${UI_STACK.card} ${UI_DIALOG.scrollBody} pr-2 pb-2`}>
          {nothingToChase ? (
            <p className={UI_TEXT.bodyMuted}>
              {isPayment
                ? say("This booking is paid in full — there is nothing to chase.")
                : say("Every traveller on this booking has completed their documents.")}
            </p>
          ) : (
            <>
              <div className="divide-y divide-border/60 border-y border-border/60 tabular-nums *:py-2">
                {isPayment ? (
                  can.viewFinance &&
                  booking && (
                    <div className={UI_ROW.split}>
                      <span className={UI_TEXT.meta}>
                        {say("Outstanding balance")}
                      </span>
                      <span className="text-xs font-semibold tabular-nums text-destructive">
                        {formatLedgerAmount(
                          booking.outstandingBalance,
                          currency,
                        )}
                      </span>
                    </div>
                  )
                ) : (
                  <div className={UI_ROW.split}>
                    <span className={UI_TEXT.meta}>
                      {say("Travellers with documents outstanding")}
                    </span>
                    <span className={`${UI_TEXT.number} font-semibold`}>
                      {outstandingTravellers.length}{" "}{say("of")}{" "}{travellers.length}
                    </span>
                  </div>
                )}
                <div className={UI_ROW.split}>
                  <span className={UI_TEXT.meta}>
                    {say("Last")}{" "}{isPayment ? "payment" : "document"}{" "}{say("draft saved")}
                  </span>
                  <span className={UI_TEXT.label}>
                    {lastReminder
                      ? td("agoBy", { when: relativeTimestamp(lastReminder.createdAt), name: displayActorName(lastReminder.actorName) })
                      : say("Never")}
                  </span>
                </div>
              </div>

              <div className={UI_STACK.field}>
                <span className={UI_TEXT.labelMuted}>{say("Channel")}</span>
                <div className="grid grid-cols-3 gap-2" role="group" aria-label={say("Channel")}>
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
                      {say(entry.label)}
                    </Button>
                  ))}
                </div>
              </div>

              <div className={UI_STACK.field}>
                <InputGroup>
                  <InputGroupAddon align="block-start">
                    <InputGroupText className="w-full justify-between pb-0">
                      <p>{say("Message")}</p>
                      <Button
                        type="button"
                        variant="ghost"
                        size="xs"
                        className="-mr-1.5"
                        onClick={copyDraft}
                      >
                        {copied ? <Check /> : <Copy />}
                        {copied ? say("Copied") : say("Copy draft")}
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
                  {say("Saving does not send anything. Copy the draft and send it")}{" "}
                  {SEND_FROM[channel]}{say(". The saved draft is recorded on this group's activity trail.")}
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
          <Button variant="ghost" onClick={onClose} disabled={isPending}>
            {say("Cancel")}
          </Button>
          <Button
            disabled={isPending || nothingToChase || body.trim().length < 10}
            onClick={submit}
          >
            {isPending && <Loader2 className="animate-spin" />}
            {say("Save reminder draft")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default SendReminderDialog;
