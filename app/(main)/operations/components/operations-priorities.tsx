"use client";

import { ListChecks } from "lucide-react";
import React, { useMemo } from "react";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/tone-badge";

import { isSupplierPending } from "@/lib/data/operations/operations-status";

import { useOperations } from "../operations-store";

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
 * A rules-based pointer to where staff should look next: every number is a plain query over
 * the loaded snapshot. No model is involved; Copilot's own work is reported separately.
 */
const OperationsPriorities = ({ snapshot, onOpenTab }: OperationsPrioritiesProps) => {
  const { can } = useOperations();
  const summary = useMemo(() => {
    const rank: Record<string, number> = { BLOCKED: 0, AT_RISK: 1 };
    const priorityGroup = [...snapshot.groups].sort(
      (a, b) =>
        (rank[a.readinessStatus] ?? 2) - (rank[b.readinessStatus] ?? 2) || a.readinessScore - b.readinessScore,
    )[0];
    const unconfirmedSuppliers = snapshot.supplierRows.filter(isSupplierPending);
    const capacityMismatches = [
      ...snapshot.transports.filter((t) => t.vehicleCapacity !== null && t.passengerCount !== null && t.vehicleCapacity < t.passengerCount),
      ...snapshot.accommodations.filter((a) => a.roomingTone === "danger"),
      ...snapshot.flights.filter((f) => f.issues.some((issue) => issue.kind === "SEATS_SHORT")),
    ];
    const guidelessGroups = snapshot.groups.filter((g) => !g.primaryGuideName);
    const unassignedTasks = snapshot.tasks.filter((t) => t.status !== "COMPLETE" && !t.ownerName);

    return { priorityGroup, unconfirmedSuppliers, capacityMismatches, guidelessGroups, unassignedTasks };
  }, [snapshot]);

  if (snapshot.groups.length === 0) {
    return (
      <Card className="gap-3">
        <div className="flex items-center gap-2">
          <ListChecks className="size-4 text-primary" />
          <h3 className="text-sm font-semibold text-foreground">Operations priorities</h3>
        </div>
        <EmptyState title="Nothing to summarise" description="No active groups right now." />
      </Card>
    );
  }

  const blockers = summary.priorityGroup?.blockers.slice(0, 3) ?? [];

  return (
    <Card className="gap-3">
      <div className="flex items-center gap-2">
        <ListChecks className="size-4 text-primary" />
        <h3 className="text-sm font-semibold text-foreground">Operations priorities</h3>
      </div>

      {summary.priorityGroup && (
        <p className="text-xs font-medium text-foreground">
          {summary.priorityGroup.groupName} is {PRIORITY_STATUS[summary.priorityGroup.readinessStatus] ?? "not yet ready"}.
        </p>
      )}

      {blockers.length > 0 && (
        <div>
          <p className="text-[11px] font-medium text-muted-foreground mb-1">Main blockers</p>
          <ol className="flex flex-col gap-1 text-xs text-muted-foreground list-decimal list-inside">
            {blockers.map((b) => (
              <li key={b.id}>{b.message}</li>
            ))}
          </ol>
        </div>
      )}

      {(can.viewSupplierBoard || can.assignedGroupOnly) && (
      <ul className="flex flex-col gap-1 text-xs text-muted-foreground">
        {can.viewSupplierBoard && <li>· {summary.unconfirmedSuppliers.length} supplier service(s) not yet confirmed</li>}
        <li>· {summary.capacityMismatches.length} capacity mismatch(es) detected across flights, hotels and transport</li>
        <li>· {summary.guidelessGroups.length} group(s) with no guide assigned</li>
        <li>· {summary.unassignedTasks.length} task(s) with no owner</li>
      </ul>
      )}

      {summary.priorityGroup && summary.priorityGroup.readinessStatus === "BLOCKED" && (
        <div className="rounded-md bg-destructive/10 p-2.5">
          <p className="text-[11px] font-medium text-destructive">Recommended action</p>
          <p className="text-[11px] text-destructive">Prioritise {summary.priorityGroup.groupName} before its next deadline.</p>
        </div>
      )}

      <Button variant="outline_without_border" size="sm" onClick={() => onOpenTab("readiness")}>
        Open Recommended Queue
      </Button>
    </Card>
  );
};

export default OperationsPriorities;
