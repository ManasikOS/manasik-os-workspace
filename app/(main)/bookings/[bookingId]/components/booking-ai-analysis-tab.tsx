"use client";

import { useDataLabel } from "@/lib/i18n/use-data-label";
import { DetailSection, Row, RowList } from "@/components/shared/detail-field";
import { useMemo, useState, useTransition } from "react";
import { Loader2, Sparkles } from "lucide-react";

import { Button } from "@/components/ui/button";
import { EmptyState, ToneBadge } from "@/components/ui/tone-badge";

import { identifyBookingBlockers, type BookingBlockerTravellerInput } from "@/lib/bookings/blockers";
import type { BookingInconsistency } from "@/lib/bookings/inconsistencies";
import type { Tone } from "@/lib/ui/tone";

import { analyzeBookingAction } from "../analysis-actions";
import { UI_STACK, UI_TEXT } from "@/design-tokens";

const SEVERITY_TONE: Record<"CRITICAL" | "WARNING", Tone> = { CRITICAL: "danger", WARNING: "warning" };

export interface BookingAiAnalysisTabProps {
  bookingId: string;
  outstandingBalance: number;
  nextDueAt: string | null;
  primaryContactName: string;
  primaryContactPhone: string;
  departureDate: string | null;
  travellers: BookingBlockerTravellerInput[];
}

/**
 * "identifyBlockers" + "detectInconsistencies" (plan §4.5). Blockers are
 * computed here, client-side, from props the page already loaded — pure
 * and free. The "Ask Manasik Copilot" button is the only thing that calls
 * the server: it fetches the two things blockers can't see (the
 * originating quote's traveller count, invoiced total) and asks the model
 * to sequence and explain what was found — never to invent a new finding.
 */
export default function BookingAiAnalysisTab({
  bookingId,
  outstandingBalance,
  nextDueAt,
  primaryContactName,
  primaryContactPhone,
  departureDate,
  travellers,
}: BookingAiAnalysisTabProps) {
  const say = useDataLabel();
  const [pending, startTransition] = useTransition();
  const [inconsistencies, setInconsistencies] = useState<BookingInconsistency[] | null>(null);
  const [narration, setNarration] = useState<{ resolutionSequence: string; inconsistencyNotes: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const blockers = useMemo(
    () =>
      identifyBookingBlockers(
        { outstandingBalance, nextDueAt, primaryContactName, primaryContactPhone, departureDate, travellers },
        new Date().toISOString(),
      ),
    [outstandingBalance, nextDueAt, primaryContactName, primaryContactPhone, departureDate, travellers],
  );

  const analyze = () => {
    setError(null);
    startTransition(async () => {
      const result = await analyzeBookingAction({ bookingId });
      if (!result.ok) {
        setError(result.error ?? say("Could not generate an explanation."));
        setInconsistencies(result.inconsistencies ?? null);
        return;
      }
      setInconsistencies(result.inconsistencies ?? []);
      setNarration({ resolutionSequence: result.resolutionSequence ?? "", inconsistencyNotes: result.inconsistencyNotes ?? "" });
    });
  };

  return (
    <div className={UI_STACK.page}>
      <DetailSection
        title={say("Blockers")}
        act={
          <Button size="sm" variant="outline_without_border" onClick={analyze} disabled={pending}>
            {pending ? <Loader2 className="animate-spin" /> : <Sparkles />}
            {say("Ask Manasik Copilot")}
          </Button>
        }
      >
        {blockers.length === 0 ? (
          <EmptyState title={say("No blockers found")} description={say("Nothing here needs attention right now.")} />
        ) : (
          <RowList>
            {blockers.map((b) => (
              <Row
                key={b.id}
                title={b.message}
                aside={<ToneBadge tone={SEVERITY_TONE[b.severity]} label={say(b.severity)} />}
              />
            ))}
          </RowList>
        )}
        {error && <p className={UI_TEXT.error}>{say(error)}</p>}
        {narration && <p className={UI_TEXT.body}>{narration.resolutionSequence}</p>}
      </DetailSection>

      {inconsistencies !== null && (
        <DetailSection title={say("Inconsistencies")}>
          {inconsistencies.length === 0 ? (
            <EmptyState title={say("Nothing inconsistent")} description={say("Quote, booking and invoice totals all agree.")} />
          ) : (
            <RowList>
              {inconsistencies.map((i) => (
                <Row key={i.id} title={i.message} />
              ))}
            </RowList>
          )}
          {narration && <p className={UI_TEXT.meta}>{narration.inconsistencyNotes}</p>}
        </DetailSection>
      )}
    </div>
  );
}
