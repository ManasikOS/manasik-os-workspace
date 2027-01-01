"use client";

import { UI_STACK, UI_TEXT } from "@/design-tokens";
import { useState } from "react";
import { Sparkles } from "lucide-react";

import ProposalDecisionDialog from "@/app/(main)/departure-groups/[groupId]/components/proposal-decision-dialog";
import { riskTone } from "@/app/(main)/departure-groups/components/agent-tone";
import { relativeTimestamp } from "@/app/(main)/departure-groups/utils";
import { Button } from "@/components/ui/button";
import { EmptyState, ToneBadge } from "@/components/ui/tone-badge";
import type { StaffRole } from "@/lib/access/departure-groups-access";
import type { AgencyOpenProposal, CopilotDailySummary } from "@/lib/data/departure-groups/departure-groups-agent";

import { cn } from "@/lib/utils";

import DashboardCard from "./dashboard-card";

/** Copilot requests waiting on a person, riskiest first. */
export default function AgentApprovals({
  totalCount,
  top,
  role,
  daily,
}: {
  totalCount: number;
  top: AgencyOpenProposal[];
  role: StaffRole;
  daily?: CopilotDailySummary | null;
}) {
  const [reviewing, setReviewing] = useState<AgencyOpenProposal | null>(null);

  return (
    <DashboardCard
      title="Copilot approvals"
      description={
        daily && daily.completedToday > 0
          ? `${totalCount} waiting · ${daily.completedToday} completed today`
          : `${totalCount} waiting on you`
      }
      href="/operations/approvals"
    >
      <ProposalDecisionDialog proposal={reviewing} role={role} open={!!reviewing} onClose={() => setReviewing(null)} />
      {top.length === 0 ? (
        <EmptyState title="Nothing waiting" description="Manasik Copilot has nothing open right now." icon={<Sparkles className="size-5" />} />
      ) : (
        <ul className="flex flex-col divide-y divide-border/40">
          {top.map((proposal) => (
            <li key={proposal.id} className={cn(UI_STACK.field, "py-3 first:pt-0 last:pb-0")}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <ToneBadge tone={riskTone(proposal.risk)} label={`${proposal.risk} risk`} />
                <span className={UI_TEXT.micro}>Expires {relativeTimestamp(proposal.expiresAt)}</span>
              </div>
              <p className={UI_TEXT.label}>{proposal.title}</p>
              <div className="flex items-center justify-between gap-2">
                <span className={cn(UI_TEXT.meta, "truncate")}>
                  {proposal.groupName} ({proposal.groupCode})
                </span>
                <Button variant="outline" size="xs" onClick={() => setReviewing(proposal)}>
                  Review
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </DashboardCard>
  );
}
