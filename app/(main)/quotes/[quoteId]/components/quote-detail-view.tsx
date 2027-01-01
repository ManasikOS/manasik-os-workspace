"use client";

import { useLeadText } from "@/app/(main)/leads/use-lead-text";
import { useTranslations } from "next-intl";
import { useDataLabel } from "@/lib/i18n/use-data-label";
import { useState, useTransition } from "react";
import { useProgressRouter as useRouter } from "@/hooks/use-progress-router";
import Link from "next/link";

import {
  Tabs,
  TabsList,
  TabsTrigger,
} from "@/components/animate-ui/components/animate/tabs";
import PageHeader from "@/components/shared/page-header";
import { Badge } from "@/components/ui/badge";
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import { ToneBadge } from "@/components/ui/tone-badge";
import {
  UI_DIALOG,
  UI_ICON,
  UI_ROW,
  UI_STACK,
  UI_TEXT,
} from "@/design-tokens";
import {
  AlertTriangle,
  Ban,
  CalendarDays,
  CheckCircle2,
  History,
  Loader2,
  MoreVertical,
  PackageCheck,
  Phone,
  Send,
  Users,
  XCircle,
} from "lucide-react";

import type { QuotesCapabilities } from "@/lib/access/quotes-access";
import type { LeadActivityRow, LeadQuoteRow, LeadRow } from "@/lib/types/leads";
import { QUOTE_STATUS_LABEL, QUOTE_STATUS_TONE } from "@/lib/quotes/status";
import { formatDate, formatExactLKR } from "@/app/(main)/leads/utils";
import { TONE_STAT_CARD, TONE_TEXT } from "@/lib/ui/tone";
import { cn } from "@/lib/utils";

import {
  cancelQuoteAction,
  convertQuoteToBookingAction,
  createQuoteRevisionAction,
  explainQuoteRiskAction,
  extendQuoteValidityAction,
  updateQuoteStatusFromDetailAction,
} from "../actions";

import {
  QuoteActivityTab,
  QuoteCommercialsTab,
  QuoteOverviewTab,
  QuotePaymentPlanTab,
} from "./quote-tabs";

export interface QuoteDetailData {
  quote: LeadQuoteRow;
  lead: LeadRow | null;
  activity: LeadActivityRow[];
  revisions: LeadQuoteRow[];
  supersedes: LeadQuoteRow | null;
  currentPricePerPerson: number | null;
  bookingReference: string | null;
  signals: {
    expiringWithoutFollowUp: boolean;
    discountOutsideBand: boolean;
    priceDiffersFromCurrent: boolean;
  };
  discountBandPercent: number;
}

const TAB_IDS = [
  "overview",
  "commercials",
  "payment-plan",
  "activity",
] as const;
type TabId = (typeof TAB_IDS)[number];
const TAB_LABELS: Record<TabId, string> = {
  overview: "Overview",
  commercials: "Commercials",
  "payment-plan": "Payment Plan",
  activity: "Activity",
};

export default function QuoteDetailView({
  data,
  can,
}: {
  data: QuoteDetailData;
  can: QuotesCapabilities;
}) {
  const td = useTranslations("quotes");
  const say = useDataLabel();
  const words = useLeadText();
  const router = useRouter();
  const { quote, lead, activity, revisions, supersedes, signals } = data;
  const [pending, startTransition] = useTransition();
  const [cancelling, setCancelling] = useState(false);
  const [cancelReason, setCancelReason] = useState("");
  const [tab, setTab] = useState<TabId>("overview");
  const [riskExplanation, setRiskExplanation] = useState<string | null>(null);
  const [explaining, setExplaining] = useState(false);

  const explainRisk = () => {
    setExplaining(true);
    startTransition(async () => {
      const result = await explainQuoteRiskAction(quote.id);
      setExplaining(false);
      setRiskExplanation(
        result.ok
          ? (result.summary ?? null)
          : (result.error ?? "Could not generate an explanation."),
      );
    });
  };

  const isOpen =
    quote.status === "DRAFT" ||
    quote.status === "PENDING_APPROVAL" ||
    quote.status === "SENT" ||
    quote.status === "VIEWED";

  const isAwaitingDecision =
    quote.status === "SENT" || quote.status === "VIEWED";

  const decide = (status: "ACCEPTED" | "DECLINED" | "DRAFT" | "SENT") =>
    startTransition(async () => {
      const result = await updateQuoteStatusFromDetailAction({
        quoteId: quote.id,
        status,
      });
      if (!result.ok) {
        toast.add({
          title: say("Could not update quote"),
          description: result.error,
        });
        return;
      }
      toast.add({
        title: td("marked", { status: say(QUOTE_STATUS_LABEL[status]) }),
      });
    });

  const revise = () =>
    startTransition(async () => {
      const result = await createQuoteRevisionAction(quote.id);
      if (!result.ok) {
        toast.add({
          title: say("Could not draft a revision"),
          description: result.error,
        });
        return;
      }
      toast.add({ title: say("Revision drafted") });
      if (result.quoteId) router.push(`/quotes/${result.quoteId}`);
    });

  const extend = (days: number) =>
    startTransition(async () => {
      const result = await extendQuoteValidityAction({
        quoteId: quote.id,
        days,
      });
      if (!result.ok) {
        toast.add({
          title: say("Could not extend validity"),
          description: result.error,
        });
        return;
      }
      toast.add({ title: td("extended", { days }) });
    });

  const confirmCancel = () =>
    startTransition(async () => {
      const result = await cancelQuoteAction({
        quoteId: quote.id,
        reason: cancelReason,
      });
      if (!result.ok) {
        toast.add({
          title: say("Could not cancel quote"),
          description: result.error,
        });
        return;
      }
      toast.add({ title: say("Quote cancelled") });
      setCancelling(false);
    });

  const convert = () =>
    startTransition(async () => {
      const result = await convertQuoteToBookingAction({
        quoteId: quote.id,
        primaryContactName: lead?.full_name ?? "—",
        primaryContactPhone: lead?.mobile ?? "",
      });
      if (!result.ok) {
        toast.add({
          title: say("Could not create booking"),
          description: result.error,
        });
        return;
      }
      toast.add({
        title: say("Booking created"),
        description: result.bookingReference,
      });
    });

  const canReject = can.rejectQuote && isAwaitingDecision;
  const canRevise = can.createQuote && quote.status !== "DRAFT";
  const canCancel = can.editQuote && isOpen;

  /** The one next step for where the quote stands; the rest sit in the menu. */
  const primaryAction = () => {
    if (can.acceptOnBehalf && isAwaitingDecision) {
      return (
        <Button onClick={() => decide("ACCEPTED")} disabled={pending}>
          <CheckCircle2 />{" "}{say("Accept")}
        </Button>
      );
    }
    if (can.approveDiscount && quote.status === "PENDING_APPROVAL") {
      return (
        <Button onClick={() => decide("DRAFT")} disabled={pending}>
          <CheckCircle2 />{" "}{say("Approve discount")}
        </Button>
      );
    }
    if (can.sendQuote && quote.status === "DRAFT") {
      return (
        <Button onClick={() => decide("SENT")} disabled={pending}>
          <Send />{" "}{say("Record as sent")}
        </Button>
      );
    }
    if (quote.booking_id) {
      return (
        <Button
          nativeButton={false}
          render={<Link href={`/bookings/${quote.booking_id}`} />}
        >
          <PackageCheck />{" "}{say("View booking")}
        </Button>
      );
    }
    if (can.convertToBooking && quote.status === "ACCEPTED") {
      return (
        <Button onClick={convert} disabled={pending}>
          {pending ? <Loader2 className="animate-spin" /> : <PackageCheck />}
          {say("Convert to booking")}
        </Button>
      );
    }
    return null;
  };

  const warnings = [
    signals.expiringWithoutFollowUp &&
      "Expiring within 72 hours with no follow-up logged.",
    signals.discountOutsideBand &&
      td("overBand", { percent: data.discountBandPercent }),
    signals.priceDiffersFromCurrent &&
      (data.currentPricePerPerson !== null
        ? td("priceDiffersNow", { price: formatExactLKR(data.currentPricePerPerson) })
        : td("priceDiffers")),
  ].filter((warning): warning is string => Boolean(warning));

  const travellerCount = quote.adults + quote.children;

  return (
    <div className="mx-auto flex w-full flex-col gap-8 pb-10">
      <div>
        <PageHeader
          title={td("title", { reference: quote.reference })}
          breadcrumb={[
            { title: "Quotes", link: "/quotes" },
            { title: quote.reference, link: `/quotes/${quote.id}` },
          ]}
          subTitle={
            lead ? (
              <>
                {lead.full_name} ·{" "}
                <span className="inline-flex items-center gap-1 tabular-nums">
                  <Phone className={UI_ICON.xs} />
                  {lead.mobile}
                </span>
              </>
            ) : (
              "—"
            )
          }
          action={
            <div className="flex items-center gap-3">
              {primaryAction()}
              {(canReject || canRevise || canCancel) && (
                <DropdownMenu>
                  <DropdownMenuTrigger
                    render={
                      <Button
                        variant="outline_without_border"
                        aria-label={say("More quote actions")}
                      >
                        <MoreVertical />
                      </Button>
                    }
                  />
                  <DropdownMenuContent align="end">
                    {canRevise && (
                      <DropdownMenuItem onClick={revise} disabled={pending}>
                        <History />{" "}{say("Revise")}
                      </DropdownMenuItem>
                    )}
                    {canReject && (
                      <DropdownMenuItem
                        variant="destructive"
                        onClick={() => decide("DECLINED")}
                        disabled={pending}
                      >
                        <XCircle />{" "}{say("Reject")}
                      </DropdownMenuItem>
                    )}
                    {canCancel && (
                      <DropdownMenuItem
                        variant="destructive"
                        onClick={() => setCancelling(true)}
                        disabled={pending}
                      >
                        <Ban />{" "}{say("Cancel quote")}
                      </DropdownMenuItem>
                    )}
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
            </div>
          }
        />

        <div className="mt-5 flex flex-wrap items-center justify-between gap-4">
          <div className={UI_ROW.actions}>
            <ToneBadge
              tone={QUOTE_STATUS_TONE[quote.status]}
              label={say(QUOTE_STATUS_LABEL[quote.status])}
            />
            {data.bookingReference && (
              <Badge variant="secondary">
                {td("booked", { reference: data.bookingReference })}
              </Badge>
            )}
            {supersedes && (
              <Link
                href={`/quotes/${supersedes.id}`}
                className={`${UI_TEXT.meta} underline`}
              >
                {td("revisionOf", { reference: supersedes.reference })}
              </Link>
            )}
            {revisions.length > 0 && (
              <Link
                href={`/quotes/${revisions[0].id}`}
                className={`${UI_TEXT.meta} underline`}
              >
                {td("revisions", { count: revisions.length })} →
              </Link>
            )}
          </div>
          <div
            className={`${UI_TEXT.bodyMuted} flex flex-wrap items-center gap-x-5 gap-y-1`}
          >
            <span className={UI_ROW.icon}>
              <CalendarDays className={UI_ICON.sm} />
              {td("validUntil", { date: formatDate(quote.valid_until, words) })}
            </span>
            <span className={UI_ROW.icon}>
              <Users className={UI_ICON.sm} />
              {td("travellers", { count: travellerCount })} ·{" "}
              {formatExactLKR(quote.total_lkr)}
            </span>
          </div>
        </div>
      </div>

      {warnings.length > 0 && (
        <Card className={cn("gap-2", TONE_STAT_CARD.warning)}>
          <ul className={UI_STACK.sm}>
            {warnings.map((warning) => (
              <li
                key={warning}
                className={cn("flex items-start gap-2 text-xs", TONE_TEXT.warning)}
              >
                <AlertTriangle className={UI_ICON.lead} />
                {warning}
              </li>
            ))}
          </ul>
          {riskExplanation ? (
            <p className={`${UI_TEXT.body} border-t border-border/40 pt-2`}>
              {riskExplanation}
            </p>
          ) : (
            <Button
              size="sm"
              variant="outline_without_border"
              className="mt-1 self-start"
              onClick={explainRisk}
              disabled={explaining}
              aria-busy={explaining}
            >
              {explaining && <Loader2 className="animate-spin" />}
              {say("Ask Manasik Copilot to explain")}
            </Button>
          )}
        </Card>
      )}

      <Tabs value={tab} onValueChange={(v) => setTab(v as TabId)}>
        <TabsList mdShadow className="w-full">
          {TAB_IDS.map((id) => (
            <TabsTrigger key={id} value={id}>
              {say(TAB_LABELS[id])}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      <div>
        {tab === "overview" && <QuoteOverviewTab quote={quote} />}
        {tab === "commercials" && (
          <QuoteCommercialsTab
            quote={quote}
            canExtend={can.sendQuote && isAwaitingDecision}
            pending={pending}
            onExtend={extend}
          />
        )}
        {tab === "payment-plan" && <QuotePaymentPlanTab quote={quote} />}
        {tab === "activity" && <QuoteActivityTab activity={activity} />}
      </div>

      <Dialog open={cancelling} onOpenChange={setCancelling}>
        <DialogContent className={UI_DIALOG.md}>
          <DialogHeader>
            <DialogTitle>{say("Cancel quote")}</DialogTitle>
            <DialogDescription>
              {quote.reference}
              {lead ? ` · ${lead.full_name}` : ""}
            </DialogDescription>
          </DialogHeader>
          <div className={UI_STACK.field}>
            <label htmlFor="cancel-quote-reason" className={UI_TEXT.label}>
              {say("Reason")}{" "}<span className="text-destructive">*</span>
            </label>
            <Textarea
              id="cancel-quote-reason"
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              placeholder={say("Why is this quote being cancelled?")}
              rows={3}
              required
            />
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setCancelling(false)}>
              {say("Back")}
            </Button>
            <Button
              variant="destructive"
              onClick={confirmCancel}
              disabled={pending || !cancelReason.trim()}
            >
              {pending && <Loader2 className="animate-spin" />}
              {say("Cancel quote")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
