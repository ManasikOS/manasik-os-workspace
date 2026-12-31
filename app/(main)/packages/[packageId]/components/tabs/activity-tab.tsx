"use client";

import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/tone-badge";
import { ActorChip } from "@/components/ui/copilot-mark";
import SectionHeading from "@/components/shared/section-heading";
import type { PackageActivityLog } from "@/lib/types/packages";
import { ArchiveRestore, Archive, Pencil, PauseCircle, PlayCircle, Send } from "lucide-react";
import React from "react";

import type { PackageChangeRequest } from "@/lib/data/packages/packages-repository";
import { formatDate } from "@/app/(main)/departure-groups/utils";

import { UI_ICON, UI_ROW, UI_TEXT } from "@/design-tokens";
import PackageChangeHistoryList from "../../../components/package-change-history-list";
import { PackageStatusBadge } from "../../../components/package-status-badges";

interface ActivityTabProps {
  activity: PackageActivityLog[];
  changeHistory: PackageChangeRequest[];
}

const ACTION_ICON: Record<PackageActivityLog["actionType"], React.ReactNode> = {
  PUBLISHED: <Send className={UI_ICON.md} />,
  SALES_CLOSED: <PauseCircle className={UI_ICON.md} />,
  REOPENED: <PlayCircle className={UI_ICON.md} />,
  ARCHIVED: <Archive className={UI_ICON.md} />,
  RESTORED: <ArchiveRestore className={UI_ICON.md} />,
  CHANGE_APPLIED: <Pencil className={UI_ICON.md} />,
};

function relativeTimestamp(iso: string): string {
  const diffMs = Date.now() - Date.parse(iso);
  const minutes = Math.round(diffMs / 60000);
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days}d ago`;
  return formatDate(iso);
}

/**
 * Lifecycle transition history — publish / close sales / reopen / archive /
 * restore, one row per `package_activity_logs` entry. Previously packages
 * had no audit trail at all (finding F4 in
 * docs/modules/packages-production-readiness-plan.md); the table and the five
 * lifecycle RPCs that write it shipped in Phase 1
 * (`20261006090000_packages_lifecycle_phase1.sql`) — this tab is the first
 * thing that actually reads it.
 */
const ActivityTab = ({ activity, changeHistory }: ActivityTabProps) => {
  return (
    <Card className="gap-4">
      <SectionHeading title="Activity" />

      {activity.length === 0 ? (
        <EmptyState title="No lifecycle activity recorded yet" />
      ) : (
        <div className="flex flex-col">
          {activity.map((entry, index) => (
            <div key={entry.id} className="flex gap-3">
              {/* Timeline rail */}
              <div className="flex flex-col items-center">
                <div className="flex size-7 shrink-0 items-center justify-center text-muted-foreground">
                  {ACTION_ICON[entry.actionType]}
                </div>
                {index < activity.length - 1 && (
                  <div className="my-1 w-px flex-1 bg-border" />
                )}
              </div>

              <div className="min-w-0 flex-1 pb-5">
                <div className={`${UI_TEXT.caption} flex flex-wrap items-center gap-x-2 gap-y-1`}>
                  {/* Relative to "now", so the server and browser text can differ by a minute. */}
                  <span className="tabular-nums" suppressHydrationWarning>
                    {relativeTimestamp(entry.createdAt)}
                  </span>
                  {entry.beforeStatus && (
                    <span className={UI_ROW.tight}>
                      <PackageStatusBadge value={entry.beforeStatus} />
                      {"→"}
                      <PackageStatusBadge value={entry.afterStatus} />
                    </span>
                  )}
                </div>
                <p className={`${UI_TEXT.body} mt-1`}>
                  <ActorChip name={entry.actorName} inline /> {entry.message}
                </p>
                {entry.reason && (
                  <p className={`${UI_TEXT.caption} mt-1`}>
                    Reason: {entry.reason}
                  </p>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <PackageChangeHistoryList history={changeHistory} />
    </Card>
  );
};

export default ActivityTab;
