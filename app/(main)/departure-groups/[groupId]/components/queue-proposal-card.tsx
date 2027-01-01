"use client";

import { useLocale } from "next-intl";
import { useDataLabel } from "@/lib/i18n/use-data-label";
import Link from "next/link";
import { Sparkles } from "lucide-react";

import { Button } from "@/components/ui/button";
import { ToneBadge } from "@/components/ui/tone-badge";

import { departureBlockerHref } from "../../attention";
import { riskTone } from "../../components/agent-tone";
import { proposalApprovalEffect, type QueueProposal } from "../../queue-proposals";
import { formatDateTime } from "../../utils";
import { UI_ROW, UI_TEXT } from "@/design-tokens";

export type QueueProposalDecision = "approve" | "dismiss";

export default function QueueProposalCard({
  groupId,
  entry,
  onReview,
}: {
  groupId: string;
  entry: QueueProposal;
  onReview: (intent?: QueueProposalDecision) => void;
}) {
  const locale = useLocale();
  const say = useDataLabel();
  const { proposal, affectedRecords, evidence } = entry;
  const access = proposal.decisionAccess;
  const processing = proposal.status === "APPROVED";

  return (
    <section aria-label={"Copilot proposal · " + proposal.title} className="space-y-3 rounded-md border border-border bg-muted/30 p-3">
      <div className={UI_ROW.actions}>
        <Sparkles aria-hidden="true" className="size-3.5 text-primary" />
        <span className={UI_TEXT.labelMuted}>{say("Copilot proposal")}</span>
        <ToneBadge tone={riskTone(proposal.risk)} label={proposal.risk + " risk"} />
        {processing && <ToneBadge tone="info" label={say("Approval in progress")} />}
      </div>
      <div>
        <p className={UI_TEXT.bodyStrong}>{proposal.title}</p>
        <p className={`${UI_TEXT.bodyMuted} mt-1`}>{proposalApprovalEffect(proposal)}</p>
      </div>
      {affectedRecords.length > 0 && (
        <div className={UI_TEXT.meta}>
          <span className="font-medium text-foreground">{say("Affected records")}</span>
          {affectedRecords.length <= 3 ? (
            <p className="mt-1">{affectedRecords.join(" · ")}</p>
          ) : (
            <details className="mt-1">
              <summary className="cursor-pointer">{affectedRecords[0]}{" "}{say("and")}{" "}{affectedRecords.length - 1}{" "}{say("more")}</summary>
              <ul className="mt-1 max-h-36 space-y-1 overflow-y-auto pl-4">
                {affectedRecords.map((label, index) => <li key={index}>{label}</li>)}
              </ul>
            </details>
          )}
        </div>
      )}
      <details className={UI_TEXT.meta}>
        <summary className="cursor-pointer font-medium text-foreground">{say("Evidence and proposed changes")}</summary>
        <p className="mt-2">{proposal.rationale}</p>
        {evidence.length > 0 && (
          <ul className="mt-2 list-disc space-y-1 pl-4">
            {evidence.map(({ label, blocker }, index) => (
              <li key={index}>
                {blocker
                  ? <Link className="underline underline-offset-2" href={departureBlockerHref(groupId, blocker)}>{label}</Link>
                  : label}
              </li>
            ))}
          </ul>
        )}
        {proposal.humanDiff.length > 0 && (
          <ul className="mt-2 space-y-1">
            {proposal.humanDiff.map(({ field, from, to }, index) => (
              <li key={index}>{field} · {String(from ?? "—")} → {String(to ?? "—")}</li>
            ))}
          </ul>
        )}
      </details>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className={UI_TEXT.meta}>
          {access?.needsHighRiskApprover && !processing
            ? say("Approval requires an agency high-risk approver")
            : <>{say("Expires")}{" "}<time dateTime={proposal.expiresAt}>{formatDateTime(proposal.expiresAt, locale)}</time></>}
        </span>
        <div className="flex flex-wrap gap-2">
          <Button variant="ghost" size="sm" onClick={() => onReview()}>{say("Review proposal")}</Button>
          {access?.dismiss && <Button variant="outline" size="sm" onClick={() => onReview("dismiss")}>{say("Dismiss")}</Button>}
          {access?.approve && <Button size="sm" onClick={() => onReview("approve")}>{say("Approve")}</Button>}
        </div>
      </div>
    </section>
  );
}
