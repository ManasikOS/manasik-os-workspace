"use client";

import { ArrowRight } from "lucide-react";
import Link from "next/link";
import React, { useMemo } from "react";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/tone-badge";
import { UI_ICON, UI_ROW, UI_TEXT } from "@/design-tokens";

import StatusDot from "./status-dot";

import type { OperationsSnapshot, OperationsTabId } from "../types";

const PRIORITY_STATUS: Record<string, string> = {
  BLOCKED: "blocked",
  AT_RISK: "at risk",
  READY: "ready",
  NOT_STARTED: "not started",
};

interface OperationsPrioritiesProps {
  snapshot: OperationsSnapshot;
  onOpenTab: (tab: OperationsTabId, filter?: string) => void;
}

/**
 * A rules-based pointer to where staff should look next: the most blocked group and its first
 * blockers. No model is involved; Copilot's own work is reported separately.
 */
const OperationsPriorities = ({ snapshot, onOpenTab }: OperationsPrioritiesProps) => {
  const priorityGroup = useMemo(() => {
    const rank: Record<string, number> = { BLOCKED: 0, AT_RISK: 1 };
    return [...snapshot.groups].sort(
      (a, b) =>
        (rank[a.readinessStatus] ?? 2) - (rank[b.readinessStatus] ?? 2) || a.readinessScore - b.readinessScore,
    )[0];
  }, [snapshot.groups]);

  if (!priorityGroup) {
    return (
      <Card className="gap-3">
        <h3 className={UI_TEXT.emphasis}>Operations priorities</h3>
        <EmptyState title="Nothing to summarise" description="No active groups right now." />
      </Card>
    );
  }

  const blockers = priorityGroup.blockers.slice(0, 3);

  return (
    <Card className="gap-2">
      <div className={`${UI_ROW.between} flex-wrap gap-x-4 gap-y-1`}>
        <div className="flex flex-wrap items-baseline gap-x-2">
          <h3 className={UI_TEXT.emphasis}>Operations priorities</h3>
          <p className={UI_TEXT.meta}>
            {priorityGroup.groupName} is {PRIORITY_STATUS[priorityGroup.readinessStatus] ?? "not yet ready"}.
          </p>
        </div>
        <Button variant="ghost" size="sm" onClick={() => onOpenTab("readiness")}>
          Open queue <ArrowRight className={UI_ICON.sm} />
        </Button>
      </div>

      {blockers.length > 0 && (
        <ul className="divide-y divide-border/40">
          {blockers.map((blocker) => (
            <li key={blocker.id}>
              <Link href={blocker.href} className="block rounded-sm py-1.5 hover:bg-muted/50">
                <StatusDot
                  tone={blocker.severity === "CRITICAL" ? "danger" : "warning"}
                  label={blocker.title}
                  className="whitespace-normal"
                />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
};

export default OperationsPriorities;
