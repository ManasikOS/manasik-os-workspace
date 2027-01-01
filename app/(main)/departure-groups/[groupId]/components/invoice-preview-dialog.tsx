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
import { toast } from "@/components/ui/toast";
import { capabilitiesForFinance } from "@/lib/access/finance-access";
import type { StaffRole } from "@/lib/access/departure-groups-access";
import { cn } from "@/lib/utils";
import { useResetOnOpen } from "@/hooks/use-reset-on-open";
import { FileText, Loader2, MessageSquare } from "lucide-react";
import React, { useEffect, useMemo, useState, useTransition } from "react";

import {
  createInvoiceAction,
  issueInvoiceAction,
  sendInvoiceAction,
} from "../../../finance/payments/actions";
import {
  getInvoiceLetterheadAction,
  type InvoiceLetterhead,
} from "../../actions";
import {
  buildInvoiceLineItems,
  invoiceLineItemsTotal,
  toInvoiceLineItemInputs,
} from "../../booking-invoice";
import { buildInvoicePdf } from "../../invoice-pdf";
import { sendViaWhatsApp } from "@/lib/inbox/quick-chat/send-via-whatsapp";
import type {
  DepartureGroupAccommodation,
  DepartureGroupBooking,
  DepartureGroupFlight,
  DepartureGroupListItem,
  DepartureGroupManifestRow,
  DepartureGroupPackageSnapshot,
  DepartureGroupTransport,
  ServiceAddon,
} from "../../types";
import { timestampedFilename } from "../../csv";
import { formatExactCurrency } from "../../utils";
import { TONE_TEXT } from "@/lib/ui/tone";
import { UI_DIALOG, UI_PANEL, UI_ROW, UI_STACK, UI_TEXT } from "@/design-tokens";

interface InvoicePreviewDialogProps {
  booking: DepartureGroupBooking | null;
  travellers: DepartureGroupManifestRow[];
  group: DepartureGroupListItem;
  role: StaffRole;
  currency: string;
  open: boolean;
  onClose: () => void;
  /** Called only after something was saved, so callers can reload just then. */
  onSaved?: () => void;
  accommodations: DepartureGroupAccommodation[];
  flights: DepartureGroupFlight[];
  transports: DepartureGroupTransport[];
  serviceAddons: ServiceAddon[];
  itinerary: DepartureGroupPackageSnapshot["itinerary"];
}

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

/** Digits only, and only if there are enough of them to plausibly be a phone number. */
function whatsappDigits(phone: string): string | null {
  const digits = phone.replace(/\D/g, "");
  return digits.length >= 8 ? digits : null;
}

/**
 * Turns a booking's live, approved charges into a real invoice: creates and
 * issues it through the existing Finance invoice tables
 * (`createInvoiceAction` / `issueInvoiceAction` — this dialog is the first
 * caller either has had), then builds and downloads a PDF from the same
 * line items so the screen and the document a customer receives can never
 * disagree.
 */
const InvoicePreviewDialog = ({
  booking,
  travellers,
  group,
  role,
  currency,
  open,
  onClose,
  onSaved,
  accommodations,
  flights,
  transports,
  serviceAddons,
  itinerary,
}: InvoicePreviewDialogProps) => {
  const td = useTranslations("detail");
  const say = useDataLabel();
  const can = capabilitiesForFinance(role);
  const [isPending, startTransition] = useTransition();
  const [letterhead, setLetterhead] = useState<InvoiceLetterhead | null>(null);
  const [generated, setGenerated] = useState<{
    id: string;
    number: string;
    /** The PDF that was built and downloaded, kept so the Quick Chat popup can attach the same file. */
    pdf: Blob | null;
  } | null>(null);

  useResetOnOpen(open, booking?.id ?? "", () => {
    setGenerated(null);
  });

  // The agency letterhead doesn't vary per booking, so it's fetched once
  // and kept — no need to null it out and re-fetch on every open.
  useEffect(() => {
    if (!open || letterhead) return;
    let cancelled = false;
    getInvoiceLetterheadAction().then((result) => {
      if (!cancelled) setLetterhead(result);
    });
    return () => {
      cancelled = true;
    };
  }, [open, letterhead]);

  const context = useMemo(
    () => ({
      accommodations,
      flights,
      transports,
      addons: serviceAddons,
      itinerary,
    }),
    [accommodations, flights, transports, serviceAddons, itinerary],
  );

  const lineItems = useMemo(
    () => buildInvoiceLineItems(travellers, context),
    [travellers, context],
  );
  const subtotal = invoiceLineItemsTotal(lineItems);

  const generate = () => {
    if (!booking || !letterhead) return;
    startTransition(async () => {
      const createResult = await createInvoiceAction({
        bookingId: booking.id,
        invoiceType: "BOOKING",
        amount: subtotal,
        currency,
        dueAt: booking.nextDueAt ?? undefined,
        lineItems: toInvoiceLineItemInputs(lineItems),
      });
      if (
        !createResult.ok ||
        !createResult.invoiceId ||
        !createResult.invoiceNumber
      ) {
        toast.add({
          title: say("Could not create invoice"),
          description: createResult.error,
        });
        return;
      }

      const issueResult = await issueInvoiceAction(createResult.invoiceId);
      if (!issueResult.ok) {
        toast.add({
          title: say("Invoice created but not issued"),
          description: issueResult.error,
        });
        onSaved?.();
        // Do not present a draft as a completed invoice or generate a
        // customer-facing PDF until the server has confirmed issuance.
        // The draft remains available under Finance → Invoices for review.
        return;
      }

      let builtPdf: Blob | null = null;
      try {
        const pdfBlob = await buildInvoicePdf({
          letterhead,
          invoiceNumber: createResult.invoiceNumber,
          issuedAt: new Date().toISOString(),
          dueAt: booking.nextDueAt,
          currency,
          bookingReference: booking.bookingReference,
          primaryContactName: booking.primaryContactName,
          primaryContactPhone: booking.primaryContactPhone,
          groupLabel: `${group.groupName} (${group.groupCode})`,
          departureDate: group.departureDate,
          travellerCount: booking.travellerCount,
          lineItems,
          amountPaid: booking.amountPaid,
        });
        builtPdf = pdfBlob;
        downloadBlob(
          pdfBlob,
          timestampedFilename(createResult.invoiceNumber, "pdf"),
        );
      } catch {
        toast.add({
          title: say("Invoice saved, but the PDF failed to build"),
          description: say("You can still find it under Finance → Invoices."),
        });
      }

      toast.add({
        title: say("Invoice generated"),
        description: `${createResult.invoiceNumber} · ${formatExactCurrency(subtotal, currency)}`,
      });
      setGenerated({
        id: createResult.invoiceId,
        number: createResult.invoiceNumber,
        pdf: builtPdf,
      });
      onSaved?.();
    });
  };

  const sendWhatsapp = () => {
    if (!booking || !generated) return;
    const digits = whatsappDigits(booking.primaryContactPhone);
    const recordSent = async () => {
      const result = await sendInvoiceAction({
        invoiceId: generated.id,
        channel: "WHATSAPP",
      });
      if (!result.ok) {
        toast.add({
          title: say("Could not record as sent"),
          description: result.error,
        });
        return false;
      }
      toast.add({ title: say("Marked as sent via WhatsApp") });
      onSaved?.();
      return true;
    };

    if (digits) {
      const summary = td("invoiceFor", { number: generated.number, group: group.groupName, amount: formatExactCurrency(subtotal, currency) });
      // With the popup the invoice is recorded as sent only once the message has gone out, and the PDF travels with it.
      const route = sendViaWhatsApp({
        channel: "WHATSAPP",
        to: digits,
        contactName: booking.primaryContactName,
        draft: summary,
        attachment: generated.pdf
          ? { file: generated.pdf, filename: timestampedFilename(generated.number, "pdf") }
          : undefined,
        onSent: async () => {
          await recordSent();
        },
        fallbackUrl: `https://wa.me/${digits}?text=${encodeURIComponent(`${summary} The PDF is attached separately.`)}`,
        onOpened: onClose,
      });
      if (route === "POPUP") return;
    }

    // The link cannot tell what the person did in WhatsApp, so the invoice is recorded straight away, as before.
    startTransition(async () => {
      await recordSent();
    });
  };

  if (!booking) return null;

  return (
    <Dialog open={open} busy={isPending} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className={UI_DIALOG.scrollingXl}>
        <DialogHeader>
          <DialogTitle>{say("Generate Invoice")}</DialogTitle>
          <DialogDescription>
            {booking.bookingReference} · {booking.primaryContactName}
          </DialogDescription>
        </DialogHeader>

        {lineItems.length === 0 ? (
          <p className={UI_TEXT.bodyMuted}>
            {say("Nothing to invoice yet — every charge on this booking is either voided or still awaiting approval.")}
          </p>
        ) : (
          <div className={`${UI_STACK.md} ${UI_DIALOG.scrollBody}`}>
            <div className={`${UI_PANEL.summary} flex shrink-0 flex-col divide-y divide-border/20 py-1`}>
              {lineItems.map((item, i) => (
                <div
                  key={i}
                  className="flex items-start justify-between gap-3 py-2"
                >
                  <div className="min-w-0">
                    <p className={UI_TEXT.meta}>
                      {item.travellerName}
                    </p>
                    <p className={`${UI_TEXT.body} truncate`}>
                      {item.title}
                    </p>
                    {item.details.map((line, j) => (
                      <p key={j} className={UI_TEXT.caption}>
                        {line}
                      </p>
                    ))}
                  </div>
                  <span
                    className={cn(
                      "text-sm tabular-nums shrink-0",
                      item.unitAmount < 0
                        ? TONE_TEXT.success
                        : "text-foreground",
                    )}
                  >
                    {formatExactCurrency(
                      item.quantity * item.unitAmount,
                      currency,
                    )}
                  </span>
                </div>
              ))}
            </div>

            <div className={`${UI_ROW.split} px-3`}>
              <span className={UI_TEXT.bodyStrong}>
                {say("Subtotal")}
              </span>
              <span className={`${UI_TEXT.emphasis} tabular-nums`}>
                {formatExactCurrency(subtotal, currency)}
              </span>
            </div>

            {generated && (
              <div className="rounded-sm bg-primary/5 px-3 py-2.5 text-xs text-foreground">
                {generated.number}{" "}{say("created and issued.")}
              </div>
            )}
          </div>
        )}

        <DialogFooter>
          <Button variant="ghost" onClick={onClose} disabled={isPending}>
            {generated ? say("Close") : say("Cancel")}
          </Button>
          {generated ? (
            <Button
              variant="outline_without_border"
              disabled={isPending}
              onClick={sendWhatsapp}
            >
              {isPending ? (
                <Loader2 className="animate-spin" />
              ) : (
                <MessageSquare />
              )}
              {say("Send via WhatsApp")}
            </Button>
          ) : (
            can.createInvoices && (
              <Button
                disabled={isPending || !letterhead || lineItems.length === 0}
                onClick={generate}
              >
                {isPending && <Loader2 className="animate-spin" />}
                {say("Generate & Download")}
              </Button>
            )
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default InvoicePreviewDialog;
