"use client";

/**
 * The Agent tab — §12.1 of
 * docs/modules/departure-operations-agent-implementation-plan.md. Everything the
 * Departure Operations Agent has concluded about this group, and every
 * proposal waiting on a human. Nothing here is computed client-side beyond
 * formatting — every finding and every proposal is a row `getGroupAgentPanel()`
 * already read.
 */

import { useLocale } from "next-intl";
import { useTranslations } from "next-intl";
import { useDataLabel } from "@/lib/i18n/use-data-label";
import { AlarmClockOff, BellOff, ChevronRight, Sparkles, TriangleAlert } from "lucide-react";
import React, { useState, useTransition } from "react";

import { useDepartureCapabilities } from "@/app/(main)/departure-groups/capabilities-context";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { toast } from "@/components/ui/toast";
import type { StaffRole } from "@/lib/access/departure-groups-access";
import type { GroupAgentPanel, GroupAgentProposal } from "@/lib/data/departure-groups/departure-groups-agent";

import { setGroupAgentSuppressionAction } from "../../../agent-proposal-actions";
import { EmptyState, ToneBadge } from "@/components/ui/tone-badge";
import { proposalStatusTone, riskTone, severityTone } from "../../../components/agent-tone";
import { formatDateTime, isPastInstant, relativeTimestamp } from "../../../utils";
import MountWhenOpened from "../../../components/mount-when-opened";
import { lazyDialog } from "@/lib/lazy-dialog";
import { UI_FEEDBACK, UI_ICON, UI_ROW, UI_STACK, UI_TEXT } from "@/design-tokens";

const loadProposalDecisionDialog = () =>
  import("../proposal-decision-dialog");
const ProposalDecisionDialog = lazyDialog(loadProposalDecisionDialog);

interface AgentTabProps {
  groupId: string;
  panel: GroupAgentPanel;
  role: StaffRole;
}

const MODE_LABELS: Record<string, string> = {
  OFF: "Off",
  SHADOW: "Shadow (preview only)",
  PROPOSE: "Propose (asks before anything external)",
  ACTIVE: "Active",
};

const RUN_LABELS: Record<string, string> = {
  OK: "Review finished",
  NOOP: "Skipped: nothing had changed",
  TOOL_ERROR: "Failed: a step errored",
  MODEL_ERROR: "Failed: the model call errored",
  REFUSAL: "Failed: the model declined",
  INCOMPLETE: "Failed: did not finish",
  GUARDRAIL_BLOCKED: "Blocked by safety checks",
};

const SUPPRESS_OPTIONS = [
  { label: "Mute for 7 days", days: 7 },
  { label: "Mute for 30 days", days: 30 },
  { label: "Mute for 90 days", days: 90 },
];

function StatusFact({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div>
      <dt className={UI_TEXT.caption}>{label}</dt>
      <dd className={UI_TEXT.bodyStrong}>{value}</dd>
      {note && <dd className={UI_TEXT.caption}>{note}</dd>}
    </div>
  );
}

const AgentTab = ({ groupId, panel, role }: AgentTabProps) => {
  const locale = useLocale();
  const td = useTranslations("detail");
  const say = useDataLabel();
  const can = useDepartureCapabilities(role);
  const [isPending, startTransition] = useTransition();
  const [reviewing, setReviewing] = useState<GroupAgentProposal | null>(null);

  const { status } = panel;
  const isSuppressed = status?.blockedBy === "MUTED";

  const mute = (days: number) => {
    startTransition(async () => {
      const result = await setGroupAgentSuppressionAction(groupId, { days, reason: "Muted from the Agent tab." });
      if (!result.ok) {
        toast.add({ title: say("Could not mute Manasik Copilot"), description: result.error });
        return;
      }
      toast.add({ title: td("mutedFor", { days }) });
    });
  };

  const unmute = () => {
    startTransition(async () => {
      const result = await setGroupAgentSuppressionAction(groupId, { days: null, reason: "" });
      if (!result.ok) {
        toast.add({ title: say("Could not unmute Manasik Copilot"), description: result.error });
        return;
      }
      toast.add({ title: say("Manasik Copilot unmuted") });
    });
  };

  if (!status) {
    return (
      <EmptyState
        title={say("Manasik Copilot is unavailable")}
        description={say("Your account is not linked to an agency, so its status cannot be shown.")}
      />
    );
  }

  const failed = !!status.lastAttempt && status.lastAttempt.status !== "OK" && status.lastAttempt.status !== "NOOP";
  const skipReason =
    status.blockedBy === "AGENCY_DISABLED"
      ? "Reviews are being skipped: Manasik Copilot is switched off for the agency."
      : status.blockedBy === "MODE_OFF"
        ? "Reviews are being skipped: the mode for this group is Off."
        : status.blockedBy === "MUTED"
          ? td("skippedMuted", { until: formatDateTime(status.mutedUntil!, locale), reason: status.mutedReason ? ` (${status.mutedReason})` : "" })
          : null;

  return (
    <>
      <MountWhenOpened open={!!reviewing}>
        <ProposalDecisionDialog proposal={reviewing} role={role} open={!!reviewing} onClose={() => setReviewing(null)} />
      </MountWhenOpened>

      <div className="flex flex-col gap-6">
        {/* Header strip */}
        <Card className="gap-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className={UI_ROW.default}>
              <Sparkles className="size-4 text-primary" />
              <h3 className={UI_TEXT.emphasis}>{say("Manasik Copilot")}</h3>
              <ToneBadge
                tone={status.blockedBy ? "neutral" : status.mode === "SHADOW" ? "info" : "success"}
                label={status.blockedBy === "AGENCY_DISABLED" ? say("Switched off") : (MODE_LABELS[status.mode] ?? status.mode)}
              />
              {isSuppressed && <ToneBadge tone="warning" label={say("Muted")} />}
            </div>

            {can.manageReadiness && (
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button variant="outline_without_border" size="sm" disabled={isPending}>
                    <BellOff className={UI_ICON.sm} /> {isSuppressed ? say("Muted") : say("Mute Copilot")} <ChevronRight className={UI_ICON.sm} />
                  </Button>
                }
              />
              <DropdownMenuContent align="end">
                {isSuppressed ? (
                  <DropdownMenuItem onClick={unmute}>
                    <AlarmClockOff />{" "}{say("Unmute now")}
                  </DropdownMenuItem>
                ) : (
                  SUPPRESS_OPTIONS.map((opt) => (
                    <DropdownMenuItem key={opt.days} onClick={() => mute(opt.days)}>
                      {say(opt.label)}
                    </DropdownMenuItem>
                  ))
                )}
              </DropdownMenuContent>
            </DropdownMenu>
            )}
          </div>

          {skipReason && <p className={UI_TEXT.meta}>{skipReason}</p>}
          {status.modeChange && (
            <p className={UI_TEXT.meta}>
              {status.modeChange.reason}
              {status.modeChange.at && ` (${formatDateTime(status.modeChange.at, locale)})`}
            </p>
          )}

          <dl className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <StatusFact
              label={say("Last attempt")}
              value={status.lastAttempt ? relativeTimestamp(status.lastAttempt.at) : "Never"}
              note={status.lastAttempt ? (RUN_LABELS[status.lastAttempt.status] ?? status.lastAttempt.status) : undefined}
            />
            <StatusFact
              label={say("Last successful review")}
              value={status.lastReview ? relativeTimestamp(status.lastReview.at) : "Never"}
              note={status.lastReview?.preview ? "Preview only" : undefined}
            />
            <StatusFact
              label={say("Next eligible review")}
              value={status.nextEligibleAt ? (isPastInstant(status.nextEligibleAt) ? "Due now" : formatDateTime(status.nextEligibleAt, locale)) : status.blockedBy ? "Not scheduled" : "Next scheduled sweep"}
              note={status.quietRuns > 0 ? td("quietChecks", { count: status.quietRuns }) : undefined}
            />
          </dl>
        </Card>

        {failed && (
          <div role="alert" className={UI_FEEDBACK.errorBanner}>
            <TriangleAlert className={UI_ICON.lead} />
            <span>
              {say("The latest attempt did not finish")}
              {status.lastAttempt!.error ? `: ${status.lastAttempt!.error}` : "."}{" "}{say("Earlier findings are still shown below.")}
            </span>
          </div>
        )}

        {/* Findings of the latest finished review */}
        <div>
          <p className={`${UI_TEXT.emphasis} mb-2`}>
            {status.lastReview ? td("findingsReviewed", { when: relativeTimestamp(status.lastReview.at) }) : say("Findings")}
          </p>
          {status.lastReview?.preview && (
            <p className={`${UI_TEXT.meta} mb-2`}>{say("Preview only: nothing from this review was saved or sent for approval.")}</p>
          )}
          {!status.lastReview ? (
            <p className={UI_TEXT.bodyMuted}>{say("No review has finished for this group yet.")}</p>
          ) : status.lastReview.findings.length === 0 ? (
            <p className={UI_TEXT.bodyMuted}>{say("The last review raised no findings.")}</p>
          ) : (
            <div className={UI_STACK.sm}>
              {status.lastReview.findings.map((f) => (
                <Card key={f.id} className="gap-1.5 p-3">
                  <div className={UI_ROW.default}>
                    <ToneBadge tone={severityTone(f.severity)} label={f.severity} />
                    <span className={UI_TEXT.meta}>{f.category}</span>
                  </div>
                  <p className={UI_TEXT.bodyStrong}>{f.headline}</p>
                  <p className={UI_TEXT.meta}>{f.detail}</p>
                </Card>
              ))}
            </div>
          )}
        </div>

        {/* Pending approvals */}
        <div>
          <p className={`${UI_TEXT.emphasis} mb-2`}>
            {say("Pending approvals")}{" "}{panel.openProposals.length > 0 && `(${panel.openProposals.length})`}
          </p>
          {panel.openProposals.length === 0 ? (
            <p className={UI_TEXT.bodyMuted}>{say("Nothing waiting on a decision.")}</p>
          ) : (
            <div className={UI_STACK.sm}>
              {panel.openProposals.map((p) => (
                <Card key={p.id} className="gap-2 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className={UI_ROW.default}>
                      <ToneBadge tone={riskTone(p.risk)} label={`${p.risk} risk`} />
                      {p.status === "APPROVED" && <ToneBadge tone="info" label={say("Approving…")} />}
                    </div>
                    <span className={UI_TEXT.caption}>{say("Expires")}{" "}{relativeTimestamp(p.expiresAt)}</span>
                  </div>
                  <p className={UI_TEXT.bodyStrong}>{p.title}</p>
                  <p className={`${UI_TEXT.meta} line-clamp-2`}>{p.rationale}</p>
                  <div>
                    <Button variant="outline_without_border" size="sm" onClick={() => setReviewing(p)}>
                      <Sparkles className={UI_ICON.sm} />{" "}{say("Review")}
                    </Button>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </div>

        {/* Recent decisions */}
        {panel.recentDecisions.length > 0 && (
          <div>
            <p className={`${UI_TEXT.emphasis} mb-2`}>{say("Recent decisions")}</p>
            <div className={UI_STACK.field}>
              {panel.recentDecisions.map((p) => (
                <div key={p.id} className="flex items-center justify-between gap-2 text-xs border-b py-1.5 last:border-0">
                  <span className="text-foreground truncate">{p.title}</span>
                  <div className="flex items-center gap-2 shrink-0">
                    <ToneBadge tone={proposalStatusTone(p.status)} label={p.status.replace(/_/g, " ")} />
                    <span className="text-muted-foreground">{p.decidedAt ? relativeTimestamp(p.decidedAt) : ""}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </>
  );
};

export default AgentTab;
