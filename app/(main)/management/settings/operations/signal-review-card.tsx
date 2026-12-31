"use client";

import { Check, X } from "lucide-react";
import { useState, useTransition } from "react";

import { ToneBadge } from "@/components/ui/tone-badge";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import type { SignalForReview } from "@/lib/data/inbox/inbox-signal-review-repository";
import { SIGNAL_LABELS } from "@/lib/inbox/intelligence/rail-view";
import type { SignalCode } from "@/lib/inbox/intelligence/contracts";
import type {
  GateState,
  SignalPrecisionSummary,
} from "@/lib/inbox/risk/precision";

import { reviewInboxSignalAction } from "./signal-review-actions";
import { UI_ICON, UI_PANEL, UI_ROW, UI_STACK, UI_TEXT } from "@/design-tokens";
import { SettingsGroup } from "../components/settings-group";

const signalName = (code: string) =>
  SIGNAL_LABELS[code as SignalCode] ?? code.toLowerCase().replaceAll("_", " ");

const GATE_TEXT: Record<GateState, string> = {
  NO_TARGET: "No target set",
  NEEDS_MORE_REVIEWS: "Needs more reviews",
  MET: "Target met",
  NOT_MET: "Below target",
};

/**
 * "Was Copilot right?" — MI4.1b. Copilot's risk checks run quietly at first (shadow mode), so staff never see them in a
 * conversation. This card is where a person judges them: one tap each, once per signal. The percentages below are what decide
 * whether a check is good enough to be switched on for the team.
 */
export function SignalReviewCard({
  precision,
  queue,
  canReview,
}: {
  precision: SignalPrecisionSummary[];
  queue: SignalForReview[];
  canReview: boolean;
}) {
  const [judged, setJudged] = useState<ReadonlySet<string>>(new Set());
  const [pending, startTransition] = useTransition();

  function judge(signalId: string, verdict: "CORRECT" | "WRONG") {
    startTransition(async () => {
      const result = await reviewInboxSignalAction({ signalId, verdict });
      if (!result.ok) {
        toast.add({
          title: "Could not save your verdict",
          description: result.error ?? "Please try again.",
        });
        return;
      }
      setJudged((current) => new Set(current).add(signalId));
    });
  }

  const waiting = queue.filter((signal) => !judged.has(signal.id));

  return (
    <SettingsGroup
      title="Copilot accuracy check"
      description="Tell us whether each warning Copilot raised was right. A check is only switched on for your team once enough of its warnings have been judged correct."
    >
        <section className={UI_STACK.sm}>
          <h4 className={UI_TEXT.labelMuted}>How accurate each check is</h4>
          {precision.length === 0 ? (
            <p className={UI_TEXT.bodyMuted}>
              No warnings have been raised yet, so there is nothing to measure.
            </p>
          ) : (
            <ul className="divide-y divide-border/20">
              {precision.map((row) => (
                <li
                  key={row.signalCode}
                  className="flex flex-wrap items-center justify-between gap-2 py-2.5"
                >
                  <span className={UI_TEXT.bodyStrong}>
                    {signalName(row.signalCode)}
                  </span>
                  <span className={`${UI_ROW.actions} ${UI_TEXT.meta}`}>
                    <span className="tabular-nums">
                      {row.reviewed === 0
                        ? "Not judged yet"
                        : `${row.correct} of ${row.reviewed} correct (${Math.round((row.precision ?? 0) * 100)}%)`}
                    </span>
                    <ToneBadge
                      tone={row.gate === "MET" ? "success" : "neutral"}
                      label={`${GATE_TEXT[row.gate]}${
                        row.gate === "NEEDS_MORE_REVIEWS"
                          ? ` · ${row.reviewsStillNeeded} more`
                          : ""
                      }${row.target ? ` · target ${Math.round(row.target * 100)}%` : ""}`}
                    />
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className={UI_STACK.sm}>
          <h4 className={UI_TEXT.labelMuted}>
            Warnings waiting for your judgement
          </h4>
          {waiting.length === 0 ? (
            <p className={UI_TEXT.bodyMuted}>
              Nothing is waiting. New warnings appear here as customers write
              in.
            </p>
          ) : (
            <ul className={UI_STACK.sm}>
              {waiting.map((signal) => (
                <li
                  key={signal.id}
                  className={`${UI_PANEL.summary} ${UI_STACK.sm}`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className={UI_TEXT.bodyStrong}>
                      {signalName(signal.signalCode)}
                    </span>
                    <ToneBadge
                      tone="neutral"
                      label={
                        signal.detector === "MODEL"
                          ? `AI reading · ${Math.round(signal.confidence * 100)}% sure`
                          : "Keyword match"
                      }
                    />
                  </div>
                  {signal.snippets.length > 0 ? (
                    <blockquote className={`${UI_TEXT.bodyMuted} border-l-2 pl-3`}>
                      {signal.snippets.map((snippet) => (
                        <p key={snippet}>{snippet}</p>
                      ))}
                    </blockquote>
                  ) : (
                    <p className={UI_TEXT.bodyMuted}>
                      No quote was saved with this warning.
                    </p>
                  )}
                  {canReview && (
                    <div className={UI_ROW.actions}>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={pending}
                        onClick={() => judge(signal.id, "CORRECT")}
                      >
                        <Check className={UI_ICON.sm} />
                        Warning was right
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={pending}
                        onClick={() => judge(signal.id, "WRONG")}
                      >
                        <X className={UI_ICON.sm} />
                        Warning was wrong
                      </Button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
          {!canReview && (
            <p className={UI_TEXT.meta}>
              Only Sales, Operations, Finance and admins can judge warnings.
            </p>
          )}
        </section>
    </SettingsGroup>
  );
}
