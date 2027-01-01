"use client";

/**
 * Approve / Reject for one agent proposal — §12.1 of
 * docs/modules/departure-operations-agent-implementation-plan.md. "Edit & Approve"
 * (§9.2) is deliberately not built here yet: editing needs a per-kind form
 * generated from the executor's own Zod schema (18 different shapes), which
 * is real work on its own — approve-as-written or reject covers the core
 * workflow this phase delivers.
 */

import { useLocale } from "next-intl";
import { useDataLabel } from "@/lib/i18n/use-data-label";
import { AlertTriangle, ArrowRight, Loader2 } from "lucide-react";
import { useDepartureCapabilities } from "@/app/(main)/departure-groups/capabilities-context";
import React, { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import { useResetOnOpen } from "@/hooks/use-reset-on-open";
import type { StaffRole } from "@/lib/access/departure-groups-access";
import type { DepartureGroupCapabilities } from "@/lib/access/departure-groups-access";

import {
  approveAgentProposalAction,
  rejectAgentProposalAction,
} from "../../agent-proposal-actions";
import type { GroupAgentProposal } from "@/lib/data/departure-groups/departure-groups-agent";
import { ToneBadge } from "@/components/ui/tone-badge";
import { proposalStatusTone, riskTone } from "../../components/agent-tone";
import { formatDateTime } from "../../utils";
import { TONE_CLASS } from "@/lib/ui/tone";
import { cn } from "@/lib/utils";
import { proposalApprovalEffect, proposalDraftMessage } from "../../queue-proposals";
import type { QueueProposalDecision } from "./queue-proposal-card";
import { UI_ICON, UI_ROW, UI_STACK, UI_TEXT } from "@/design-tokens";

interface ProposalDecisionDialogProps {
  proposal: GroupAgentProposal | null;
  role: StaffRole;
  open: boolean;
  onClose: () => void;
  intent?: QueueProposalDecision;
  affectedRecords?: string[];
}

const ProposalDecisionDialog = ({ proposal, role, open, onClose, intent, affectedRecords }: ProposalDecisionDialogProps) => {
  const locale = useLocale();
  const say = useDataLabel();
  const [isPending, startTransition] = useTransition();
  const [decisionNote, setDecisionNote] = useState("");
  const [error, setError] = useState<string | null>(null);

  useResetOnOpen(open, proposal?.id ?? "", () => {
    setDecisionNote("");
    setError(null);
  });

  const can = useDepartureCapabilities(role);

  if (!proposal) return null;

  const capabilityKey = proposal.requiredCapability as keyof DepartureGroupCapabilities;
  const actionable = proposal.status === "PROPOSED";
  const canDecide = actionable && can[capabilityKey] === true;
  const canApprove = proposal.decisionAccess?.approve ?? canDecide;
  const canDismiss = proposal.decisionAccess?.dismiss ?? canDecide;
  const showApprove = canApprove && intent !== "dismiss";
  const showDismiss = canDismiss && intent !== "approve";
  const draft = proposalDraftMessage(proposal);

  const approve = () => {
    setError(null);
    startTransition(async () => {
      const result = await approveAgentProposalAction(proposal.id);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      toast.add({ title: say("Proposal approved and applied"), description: proposal.title });
      onClose();
    });
  };

  const reject = () => {
    setError(null);
    if (proposal.risk !== "LOW" && !decisionNote.trim()) {
      setError(say("Enter a reason to dismiss this proposal."));
      return;
    }
    startTransition(async () => {
      const result = await rejectAgentProposalAction(proposal.id, decisionNote.trim() || undefined);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      toast.add({ title: say("Proposal dismissed"), description: proposal.title });
      onClose();
    });
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !next && !isPending && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className={UI_ROW.default}>
            {intent === "approve" ? say("Approve proposal") : intent === "dismiss" ? say("Dismiss proposal") : proposal.title}
          </DialogTitle>
          <DialogDescription>
            {intent && <>{proposal.title} · </>}{say("Expires")}{" "}{formatDateTime(proposal.expiresAt, locale)}
          </DialogDescription>
        </DialogHeader>

        <div className={UI_ROW.actions}>
          <ToneBadge tone={riskTone(proposal.risk)} label={`${proposal.risk} risk`} />
          <ToneBadge tone={proposalStatusTone(proposal.status)} label={proposal.status.replace(/_/g, " ")} />
        </div>

        <div className={`${UI_STACK.card} py-1`}>
          <p className={UI_TEXT.body}>{proposal.rationale}</p>
          <div>
            <p className={`${UI_TEXT.labelMuted} mb-1`}>{say("On approval")}</p>
            <p className="text-sm">{proposalApprovalEffect(proposal)}</p>
          </div>
          {affectedRecords && affectedRecords.length > 0 && (
            <div>
              <p className={`${UI_TEXT.labelMuted} mb-1`}>{say("Affected records")}</p>
              <ul className="max-h-36 overflow-y-auto text-sm">
                {affectedRecords.map((record, index) => <li key={index}>{record}</li>)}
              </ul>
            </div>
          )}

          {proposal.humanDiff.length > 0 && (
            <div className="rounded-md border p-3">
              <p className="text-xs font-medium text-muted-foreground mb-2">{say("What changes")}</p>
              <div className={UI_STACK.field}>
                {proposal.humanDiff.map((line, i) => (
                  <div key={i} className="flex items-center gap-2 text-sm">
                    <span className="text-muted-foreground min-w-24">{line.field}</span>
                    <span className="text-muted-foreground/70">{String(line.from ?? "—")}</span>
                    <ArrowRight className="size-3 text-muted-foreground" />
                    <span className="font-medium text-foreground">{String(line.to ?? "—")}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {proposal.evidence.length > 0 && (
            <div>
              <p className="text-xs font-medium text-muted-foreground mb-1">{say("Evidence")}</p>
              <ul className="flex flex-col gap-0.5 text-xs text-muted-foreground list-disc list-inside">
                {proposal.evidence.map((e, i) => (
                  <li key={i}>{say(e.label)}</li>
                ))}
              </ul>
            </div>
          )}

          {draft && (
            <div>
              <p className="text-xs font-medium text-muted-foreground mb-1">{say("Draft message")}</p>
              <div className="rounded-md bg-muted/40 p-2.5 text-sm whitespace-pre-wrap">{draft}</div>
            </div>
          )}

          {actionable && (!canApprove || !canDismiss) && (
            <div className={cn("flex items-start gap-2 rounded-md p-2.5 text-xs", TONE_CLASS.warning)}>
              <AlertTriangle className={UI_ICON.lead} />
              <span>{proposal.decisionAccess?.needsHighRiskApprover
                ? say("Approval requires an agency high-risk approver.")
                : say("This proposal may require another approver or may have expired.")}</span>
            </div>
          )}

          {showDismiss && (
            <div>
              <label htmlFor="proposal-dismiss-reason" className={`${UI_TEXT.labelMuted} mb-1 block`}>
                {say("Dismissal reason")}{" "}{proposal.risk !== "LOW" && <span className="text-destructive">{say("(required)")}</span>}
              </label>
              <Textarea
                id="proposal-dismiss-reason"
                value={decisionNote}
                onChange={(e) => setDecisionNote(e.target.value)}
                placeholder={say("Why should Copilot drop this proposal?")}
                rows={2}
                disabled={isPending}
              />
            </div>
          )}

          {error && <p role="alert" className={UI_TEXT.error}>{error}</p>}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={isPending}>
            {say("Close")}
          </Button>
          {showDismiss && (
            <Button variant="outline" onClick={reject} disabled={isPending}>
              {isPending ? <Loader2 className="animate-spin" /> : null}{" "}{say("Dismiss")}
            </Button>
          )}
          {showApprove && (
            <Button onClick={approve} disabled={isPending}>
              {isPending ? <Loader2 className="animate-spin" /> : null}{" "}{say("Approve")}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default ProposalDecisionDialog;
