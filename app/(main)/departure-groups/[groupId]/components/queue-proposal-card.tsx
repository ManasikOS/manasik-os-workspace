"use client";

import Link from "next/link";
import { Sparkles } from "lucide-react";

import { Button } from "@/components/ui/button";
import { ToneBadge } from "@/components/ui/tone-badge";

import { departureBlockerHref } from "../../attention";
import { riskTone } from "../../components/agent-tone";
import { proposalApprovalEffect, type QueueProposal } from "../../queue-proposals";
import { formatDateTime } from "../../utils";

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
  const { proposal, affectedRecords, evidence } = entry;
  const access = proposal.decisionAccess;
  const processing = proposal.status === "APPROVED";

  return (
    <section aria-label={"Copilot proposal · " + proposal.title} className="space-y-3 rounded-md border border-border bg-muted/30 p-3">
      <div className="flex flex-wrap items-center gap-2">
        <Sparkles aria-hidden="true" className="size-3.5 text-primary" />
        <span className="text-xs font-medium text-muted-foreground">Copilot proposal</span>
        <ToneBadge tone={riskTone(proposal.risk)} label={proposal.risk + " risk"} />
        {processing && <ToneBadge tone="info" label="Approval in progress" />}
      </div>
      <div>
        <p className="text-sm font-medium text-foreground">{proposal.title}</p>
        <p className="mt-1 text-sm text-muted-foreground">{proposalApprovalEffect(proposal)}</p>
      </div>
      {affectedRecords.length > 0 && (
        <div className="text-xs text-muted-foreground">
          <span className="font-medium text-foreground">Affected records</span>
          {affectedRecords.length <= 3 ? (
            <p className="mt-1">{affectedRecords.join(" · ")}</p>
          ) : (
            <details className="mt-1">
              <summary className="cursor-pointer">{affectedRecords[0]} and {affectedRecords.length - 1} more</summary>
              <ul className="mt-1 max-h-36 space-y-1 overflow-y-auto pl-4">
                {affectedRecords.map((label, index) => <li key={index}>{label}</li>)}
              </ul>
            </details>
          )}
        </div>
      )}
      <details className="text-xs text-muted-foreground">
        <summary className="cursor-pointer font-medium text-foreground">Evidence and proposed changes</summary>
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
        <span className="text-xs text-muted-foreground">
          {access?.needsHighRiskApprover && !processing
            ? "Approval requires an agency high-risk approver"
            : <>Expires <time dateTime={proposal.expiresAt}>{formatDateTime(proposal.expiresAt)}</time></>}
        </span>
        <div className="flex flex-wrap gap-2">
          <Button variant="ghost" size="sm" onClick={() => onReview()}>Review proposal</Button>
          {access?.dismiss && <Button variant="outline" size="sm" onClick={() => onReview("dismiss")}>Dismiss</Button>}
          {access?.approve && <Button size="sm" onClick={() => onReview("approve")}>Approve</Button>}
        </div>
      </div>
    </section>
  );
}
