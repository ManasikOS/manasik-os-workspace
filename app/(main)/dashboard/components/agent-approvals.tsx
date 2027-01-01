"use client";

import { useFormatter, useLocale, useTranslations } from "next-intl";
import { useDataLabel } from "@/lib/i18n/use-data-label";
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
  const t = useTranslations("dashboard.approvals");
  const dataLabel = useDataLabel();
  const locale = useLocale();
  const format = useFormatter();
  const when = (iso: string) => (locale === "ar" ? format.relativeTime(new Date(iso)) : relativeTimestamp(iso));
  const [reviewing, setReviewing] = useState<AgencyOpenProposal | null>(null);

  return (
    <DashboardCard
      title={t("title")}
      description={
        daily && daily.completedToday > 0
          ? t("waitingDone", { waiting: totalCount, done: daily.completedToday })
          : t("waiting", { count: totalCount })
      }
      href="/operations/approvals"
    >
      <ProposalDecisionDialog proposal={reviewing} role={role} open={!!reviewing} onClose={() => setReviewing(null)} />
      {top.length === 0 ? (
        <EmptyState title={t("none")} description={t("noneDescription")} icon={<Sparkles className="size-5" />} />
      ) : (
        <ul className="flex flex-col divide-y divide-border/40">
          {top.map((proposal) => (
            <li key={proposal.id} className={cn(UI_STACK.field, "py-3 first:pt-0 last:pb-0")}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <ToneBadge tone={riskTone(proposal.risk)} label={t("risk", { risk: dataLabel(proposal.risk) })} />
                <span className={UI_TEXT.micro}>{t("expires", { when: when(proposal.expiresAt) })}</span>
              </div>
              <p className={UI_TEXT.label}>{proposal.title}</p>
              <div className="flex items-center justify-between gap-2">
                <span className={cn(UI_TEXT.meta, "truncate")}>
                  {proposal.groupName} ({proposal.groupCode})
                </span>
                <Button variant="outline" size="xs" onClick={() => setReviewing(proposal)}>
                  {t("review")}
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </DashboardCard>
  );
}
