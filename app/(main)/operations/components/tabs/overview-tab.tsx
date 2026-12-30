"use client";

import React, { useMemo } from "react";

import { colomboDayKey } from "@/lib/date";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/tone-badge";
import SectionHeading from "@/components/shared/section-heading";

import {
  readinessStatusTone,
  supplierStatusTone,
  taskPriorityLabel,
  taskPriorityTone,
  taskStatusTone,
} from "@/lib/data/operations/operations";
import { OVERVIEW_LIST_CAP } from "@/lib/data/operations/operations-copy";
import { isSupplierPending } from "@/lib/data/operations/operations-status";

import { useOperations } from "../../operations-store";
import type { OperationsTabId } from "../../types";
import {
  SUPPLIER_STATUS_LABELS,
  TASK_STATUS_LABELS,
  daysRemainingLabel,
  formatDate,
  formatDateTime,
} from "../../utils";
import CopilotStatusCard from "../copilot-status-card";
import OperationsPriorities from "../operations-priorities";
import OperationsBlockerCards from "../operations-blocker-cards";
import UpcomingGroupsBoard from "../upcoming-groups-board";

import StatusDot from "../status-dot";
import { FLIGHT_STATUS_LABELS } from "../../../departure-groups/utils";
import type { FlightStatus } from "../../../departure-groups/types";
import { displayActorName } from "@/lib/agent/identity";
import { UI_TEXT } from "@/design-tokens";

interface OverviewTabProps {
  onNavigate: (tab: OperationsTabId, filter?: string) => void;
}

const READINESS_LABELS: Record<string, string> = {
  READY: "Ready",
  AT_RISK: "At Risk",
  BLOCKED: "Blocked",
  NOT_STARTED: "Not Started",
};

/** Rows under one heading per group, so the group is named once rather than on every row. */
function byGroup<T extends { groupId: string; groupName: string }>(rows: T[]) {
  const groups = new Map<string, { groupId: string; groupName: string; rows: T[] }>();
  for (const row of rows) {
    const group = groups.get(row.groupId) ?? { groupId: row.groupId, groupName: row.groupName, rows: [] };
    group.rows.push(row);
    groups.set(row.groupId, group);
  }
  return [...groups.values()];
}

/** The agency's operational mission control — one screen answering "what
 *  can stop a group from departing, and who owns fixing it?" */
const OverviewTab = ({ onNavigate }: OverviewTabProps) => {
  const { snapshot, can, currentStaffName } = useOperations();
  const seesLogistics = can.viewSupplierBoard || can.assignedGroupOnly;

  const pendingSuppliers = useMemo(
    () =>
      [...snapshot.supplierRows]
        .filter(isSupplierPending)
        .sort((a, b) => a.daysUntilDeparture - b.daysUntilDeparture)
        .slice(0, OVERVIEW_LIST_CAP),
    [snapshot.supplierRows],
  );

  const todaysTasks = useMemo(() => {
    const today = colomboDayKey(snapshot.nowIso);
    return [...snapshot.tasks]
      .filter(
        (t) =>
          t.status !== "COMPLETE" &&
          colomboDayKey(t.dueAt) <= today,
      )
      .sort((a, b) => Date.parse(a.dueAt) - Date.parse(b.dueAt))
      .slice(0, OVERVIEW_LIST_CAP + 2);
  }, [snapshot.tasks, snapshot.nowIso]);

  const riskiestGroups = useMemo(
    () =>
      [...snapshot.groups]
        .sort((a, b) => a.readinessScore - b.readinessScore)
        .slice(0, OVERVIEW_LIST_CAP),
    [snapshot.groups],
  );

  const unassigned = useMemo(
    () =>
      snapshot.tasks
        .filter((t) => t.status !== "COMPLETE" && !t.ownerName)
        .slice(0, OVERVIEW_LIST_CAP),
    [snapshot.tasks],
  );

  const recentActivity = useMemo(
    () => snapshot.activity.filter((a) => a.isHighImpact).slice(0, 10),
    [snapshot.activity],
  );

  return (
    <div className="grid gap-6 xl:grid-cols-[1fr_320px]">
      <div className="flex flex-col gap-6 min-w-0">
        <OperationsBlockerCards onOpenTab={onNavigate} />

        <div>
          <div className="flex items-center justify-between mb-3">
            <SectionHeading title="Upcoming Groups" />
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onNavigate("readiness")}
            >
              View all →
            </Button>
          </div>
          <UpcomingGroupsBoard
            groups={snapshot.groups}
            limit={6}
            onSeeAll={() => onNavigate("readiness")}
          />
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
          {can.viewSupplierBoard && (
          <Card className="gap-3">
            <SectionHeading
              title="Supplier Confirmation Summary"
              act={
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => onNavigate("suppliers")}
                >
                  Open →
                </Button>
              }
            />

            {pendingSuppliers.length === 0 ? (
              snapshot.supplierRows.length === 0 ? (
                <EmptyState
                  title="No supplier services recorded"
                  description="Nothing has been added for active groups yet."
                />
              ) : (
                <EmptyState
                  title="All suppliers confirmed"
                  description="Every recorded flight, hotel and transport service is confirmed."
                />
              )
            ) : (
              <div className="flex flex-col gap-4">
                {byGroup(pendingSuppliers).map((group) => (
                  <div key={group.groupId}>
                    <p className={UI_TEXT.labelMuted}>
                      {group.groupName} · {daysRemainingLabel(group.rows[0].daysUntilDeparture)}
                    </p>
                    <ul className="divide-y divide-border/40">
                      {group.rows.map((s) => (
                        <li key={s.id} className="flex items-center justify-between gap-2 py-2">
                          <span className={UI_TEXT.body}>{s.serviceLabel}</span>
                          <StatusDot
                            tone={supplierStatusTone(s.status)}
                            label={SUPPLIER_STATUS_LABELS[s.status] ?? FLIGHT_STATUS_LABELS[s.status as FlightStatus] ?? s.status}
                          />
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            )}
          </Card>
          )}

          {seesLogistics && (
          <Card className="gap-3">
            <SectionHeading
              title="Today's Operations Tasks"
              act={
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => onNavigate("tasks", "Due Today")}
                >
                  Open →
                </Button>
              }
            />

            {todaysTasks.length === 0 ? (
              <EmptyState
                title="Nothing due today"
                description="The queue is clear for now."
              />
            ) : (
              <div className="flex flex-col gap-4">
                {byGroup(todaysTasks).map((group) => (
                  <div key={group.groupId}>
                    <p className={UI_TEXT.labelMuted}>{group.groupName}</p>
                    <ul className="divide-y divide-border/40">
                      {group.rows.map((t) => {
                        const priority = taskPriorityLabel(t, snapshot.nowIso);
                        return (
                          <li key={t.id} className="flex items-center justify-between gap-2 py-2">
                            <div className="min-w-0">
                              <p className={`${UI_TEXT.body} truncate`}>{t.title}</p>
                              <p className={`${UI_TEXT.caption} tabular-nums`}>{formatDateTime(t.dueAt)}</p>
                            </div>
                            <StatusDot tone={taskPriorityTone(priority)} label={priority} />
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ))}
              </div>
            )}
          </Card>
          )}

          <Card className="gap-3">
            <SectionHeading
              title="Readiness by Group"
              act={
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => onNavigate("readiness")}
                >
                  Open →
                </Button>
              }
            />

            {riskiestGroups.length === 0 ? (
              <EmptyState title="No active groups" />
            ) : (
              <ul className="divide-y divide-border/40">
                {riskiestGroups.map((g) => (
                  <li key={g.id} className="flex items-center justify-between gap-3 py-2">
                    <div className="min-w-0">
                      <p className={UI_TEXT.body}>{g.groupName}</p>
                      <p className={`${UI_TEXT.caption} truncate`}>{g.blockers[0]?.title ?? "All clear"}</p>
                    </div>
                    <div className="flex shrink-0 items-center gap-3">
                      <StatusDot
                        tone={readinessStatusTone(g.readinessStatus)}
                        label={READINESS_LABELS[g.readinessStatus] ?? g.readinessStatus}
                      />
                      <span className={`${UI_TEXT.number} w-9 text-right`}>{g.readinessScore}%</span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          {seesLogistics && (
          <Card className="gap-3">
            <SectionHeading
              title="Unassigned Work"
              act={
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => onNavigate("tasks", "Unassigned")}
                >
                  Open →
                </Button>
              }
            />

            {unassigned.length === 0 ? (
              <EmptyState title="Everything has an owner" />
            ) : (
              <div className="flex flex-col gap-4">
                {byGroup(unassigned).map((group) => (
                  <div key={group.groupId}>
                    <p className={UI_TEXT.labelMuted}>{group.groupName}</p>
                    <ul className="divide-y divide-border/40">
                      {group.rows.map((t) => (
                        <li key={t.id} className="flex items-center justify-between gap-2 py-2">
                          <span className={`${UI_TEXT.body} min-w-0 truncate`}>{t.title}</span>
                          <StatusDot tone={taskStatusTone(t.status)} label={TASK_STATUS_LABELS[t.status] ?? t.status} />
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            )}
          </Card>
          )}
        </div>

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
                      <p className={UI_TEXT.caption}>{a.groupName}</p>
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

      <div className="order-first flex flex-col gap-4 xl:order-none">
        <CopilotStatusCard />
        <OperationsPriorities snapshot={snapshot} onOpenTab={onNavigate} />
      </div>
    </div>
  );
};

export default OverviewTab;
