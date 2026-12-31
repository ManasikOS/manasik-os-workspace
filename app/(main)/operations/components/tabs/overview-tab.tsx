"use client";

import React, { useMemo } from "react";

import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/tone-badge";
import SectionHeading from "@/components/shared/section-heading";
import { UI_TEXT } from "@/design-tokens";
import { displayActorName } from "@/lib/agent/identity";

import { collapseActivity } from "../../activity-feed";
import { useOperations } from "../../operations-store";
import type { OperationsTabId } from "../../types";
import { formatDate } from "../../utils";
import OperationsBlockerCards from "../operations-blocker-cards";
import UpcomingGroupsBoard from "../upcoming-groups-board";

interface OverviewTabProps {
  onNavigate: (tab: OperationsTabId, filter?: string) => void;
}

/** The agency's operational mission control: each group's state, what needs attention, and what changed. */
const OverviewTab = ({ onNavigate }: OverviewTabProps) => {
  const { snapshot, can, currentStaffName } = useOperations();

  const recentActivity = useMemo(
    () => collapseActivity(snapshot.activity.filter((a) => a.isHighImpact)).slice(0, 8),
    [snapshot.activity],
  );

  return (
    <div className="flex min-w-0 flex-col gap-6">
        <UpcomingGroupsBoard groups={snapshot.groups} onSeeAll={() => onNavigate("readiness")} />

        <OperationsBlockerCards onOpenTab={onNavigate} />

        {can.viewSupplierBoard && (
        <Card className="gap-3">
          <SectionHeading
            title="Recent Operational Activity"
            act={
              <Button
                variant="ghost"
                size="sm"
                onClick={() => onNavigate("activity")}
              >
                Open →
              </Button>
            }
          />

          {recentActivity.length === 0 ? (
            <EmptyState title="No high-impact activity yet" />
          ) : (
            <ul className="divide-y divide-border/40">
              {recentActivity.map((a) => {
                // Accounts with no display name are recorded by email address.
                const actor = displayActorName(a.actorName);
                return (
                  <li key={a.id} className="flex items-start gap-3 py-2">
                    <span className={`${UI_TEXT.label} w-24 shrink-0 truncate pt-0.5`} title={actor}>
                      {a.actorName === currentStaffName ? "You" : actor.split("@")[0]}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className={UI_TEXT.body}>{a.message}</p>
                      <p className={UI_TEXT.caption}>{a.groupNames.join(", ")}</p>
                    </div>
                    <span className={`${UI_TEXT.numberMuted} shrink-0 pt-0.5`}>{formatDate(a.createdAt)}</span>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
        )}
    </div>
  );
};

export default OverviewTab;
