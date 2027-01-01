"use client";

import { useLocale, useTranslations } from "next-intl";
import { useDataLabel } from "@/lib/i18n/use-data-label";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { toast } from "@/components/ui/toast";
import { FileText, Loader2, Mail, MessageSquare } from "lucide-react";
import React, { useState } from "react";

import { dialDigits, pricePerPerson, QUOTE_DEPOSIT_RATE } from "@/lib/data/leads/leads";
import type { LeadPackageRow } from "@/lib/types/leads";
import { markQuoteSentAction, sendQuoteAction } from "../actions";
import { isQuickChatAvailable, openQuickChat } from "@/lib/inbox/quick-chat/open-quick-chat-event";
import { useLeads } from "../leads-store";
import type { LeadListItem } from "../types";
import { formatExactLKR, ROOM_PREFERENCE_LABELS, whatsappLink } from "../utils";
import { TONE_TEXT } from "@/lib/ui/tone";
import { cn } from "@/lib/utils";
import { UI_ICON, UI_ROW, UI_STACK, UI_TEXT } from "@/design-tokens";

interface SendQuoteSheetProps {
  lead: LeadListItem | null;
  onClose: () => void;
  onSent: () => void;
}


/**
 * Composes a quote from the lead's package + room preference + traveller
 * count, prices it at today's package rate, and stores the result as a
 * pricing *snapshot* on `lead_quotes` — a later repricing of the package must
 * not silently rewrite a quote a customer already received.
 */
const SendQuoteSheet = ({ lead, onClose, onSent }: SendQuoteSheetProps) => {
  const { store } = useLeads();
  if (!lead) return null;
  return (
    <SendQuoteForm
      key={lead.id}
      lead={lead}
      packages={store.packages}
      onClose={onClose}
      onSent={onSent}
    />
  );
};

function SendQuoteForm({
  lead,
  packages,
  onClose,
  onSent,
}: {
  lead: LeadListItem;
  packages: LeadPackageRow[];
  onClose: () => void;
  onSent: () => void;
}) {
  const say = useDataLabel();
  const locale = useLocale();
  const tParty = useTranslations("leads.party");
  const tMore = useTranslations("leads.more");
  const [sending, setSending] = useState<"WHATSAPP" | "EMAIL" | "PDF" | null>(
    null,
  );

  const roomPricePerPerson = pricePerPerson(
    { packages },
    lead.packageId,
    lead.journeyType,
    lead.roomPreference,
  );
  const total = roomPricePerPerson * lead.partySize;
  const depositPerPerson = Math.round(roomPricePerPerson * QUOTE_DEPOSIT_RATE);
  const deposit = depositPerPerson * lead.partySize;

  const groupLabel = lead.selectedDepartureGroupId
    ? "Selected departure group"
    : null;

  const send = async (via: "WHATSAPP" | "EMAIL" | "PDF") => {
    setSending(via);
    // With the Quick Chat popup available the quote is created now but only recorded as sent once the message has gone out.
    const viaPopup = via === "WHATSAPP" && isQuickChatAvailable();
    // The server prices the quote itself; the price on screen is only sent so it can refuse if it is no longer the price on offer.
    const result = await sendQuoteAction({
      leadId: lead.id,
      sentVia: via,
      expectedRoomPricePerPerson: roomPricePerPerson,
      ...(viaPopup ? { deferSend: true } : {}),
    });
    setSending(null);

    if (!result.ok) {
      toast.add({ title: say("Could not send quote"), description: result.error });
      return;
    }

    if (via === "WHATSAPP") {
      const message = `Assalamu alaikum ${lead.name},

${lead.packageName}
${lead.adults} adult(s)${
        lead.children > 0 ? `, ${lead.children} child(ren)` : ""
      } · ${ROOM_PREFERENCE_LABELS[lead.roomPreference]}
Total: ${formatExactLKR(total)}
Deposit due: ${formatExactLKR(deposit)}
Valid until: ${
        result.validUntil ? new Date(result.validUntil).toLocaleDateString() : ""
      }

Quote ${result.reference}`;

      if (viaPopup && result.reference) {
        const reference = result.reference;
        const opened = openQuickChat({
          channel: "WHATSAPP",
          to: dialDigits(lead.mobileRaw),
          contactName: lead.name,
          draft: message,
          onSent: async () => {
            const recorded = await markQuoteSentAction({ leadId: lead.id, reference, sentVia: "WHATSAPP" });
            if (!recorded.ok) {
              toast.add({ title: tMore("sentNotRecorded", { reference }), description: recorded.error });
              return;
            }
            toast.add({ title: tMore("quoteSent", { reference }), description: `${lead.name} · ${formatExactLKR(total)}` });
          },
        });
        if (opened) {
          toast.add({ title: `Quote ${reference} is ready`, description: say("Review the message in the chat and press send.") });
          onSent();
          return;
        }
      }

      const text = encodeURIComponent(message);
      window.open(
        `${whatsappLink(lead.mobileRaw)}?text=${text}`,
        "_blank",
        "noopener,noreferrer",
      );
    }

    toast.add({
      title: tMore(via === "WHATSAPP" ? "quoteSent" : "quoteRecorded", { reference: result.reference ?? "" }),
      description:
        via === "EMAIL"
          ? tMore("noEmail", { name: lead.name })
          : `${lead.name} · ${formatExactLKR(total)}`,
    });
    onSent();
  };

  return (
    <Sheet open onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="data-[side=right]:sm:max-w-md w-full">
        <SheetHeader className="gap-1">
          <SheetTitle className={UI_ROW.default}>
            <FileText className={`${UI_ICON.md} text-primary`} />{" "}{say("Send quote")}
          </SheetTitle>
          <p className={UI_TEXT.bodyMuted}>
            {lead.name} · {lead.reference}
          </p>
        </SheetHeader>

        <div className={`${UI_STACK.card} px-4 pb-6`}>
          <Card className="p-4 gap-2">
            <p className={UI_TEXT.emphasis}>
              {lead.packageName}
            </p>
            {groupLabel && (
              <p className={UI_TEXT.meta}>{groupLabel}</p>
            )}
            <p className={UI_TEXT.meta}>
              {lead.adults}{" "}{say("adult")}{lead.adults === 1 ? "" : "s"}
              {lead.children > 0
                ? `، ${tParty("children", { count: lead.children })}`.replace("،", locale === "ar" ? "،" : ",")
                : ""}{" "}
              · {say(ROOM_PREFERENCE_LABELS[lead.roomPreference])}
            </p>
            <div className="flex items-baseline justify-between mt-2 pt-2 border-t border-border/40">
              <span className={UI_TEXT.meta}>
                {formatExactLKR(roomPricePerPerson)} × {lead.partySize}
              </span>
              <span className="text-lg font-bold text-foreground tabular-nums">
                {formatExactLKR(total)}
              </span>
            </div>
            <div
              className={cn(
                "flex items-baseline justify-between",
                TONE_TEXT.success,
              )}
            >
              <span>{say("Booking deposit")}</span>
              <span className="text-sm font-semibold tabular-nums">
                {formatExactLKR(deposit)}
              </span>
            </div>
            <p className={`${UI_TEXT.caption} mt-1`}>
              {say("Valid for 7 days from today.")}
            </p>
          </Card>

          <div className={UI_STACK.sm}>
            <Button
              disabled={sending !== null}
              onClick={() => send("WHATSAPP")}
              className="justify-start"
            >
              {sending === "WHATSAPP" ? (
                <Loader2 className="animate-spin" />
              ) : (
                <MessageSquare />
              )}
              {say("Send by WhatsApp")}
            </Button>
            <Button
              variant="outline"
              disabled={sending !== null || !lead.email}
              onClick={() => send("EMAIL")}
              className="justify-start"
            >
              {sending === "EMAIL" ? (
                <Loader2 className="animate-spin" />
              ) : (
                <Mail />
              )}
              {say("Record as emailed (send it yourself)")}{!lead.email ? say("(no email on file)") : ""}
            </Button>
            <Button
              variant="outline"
              disabled={sending !== null}
              onClick={() => send("PDF")}
              className="justify-start"
            >
              {sending === "PDF" ? (
                <Loader2 className="animate-spin" />
              ) : (
                <FileText />
              )}
              {say("Record as sent (download/print separately)")}
            </Button>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}

export default SendQuoteSheet;
