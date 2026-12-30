"use client";

import { useProgressRouter as useRouter } from "@/hooks/use-progress-router";
import React, { useState } from "react";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState, PersonChip } from "@/components/ui/tone-badge";

import { readinessStatusTone } from "@/lib/data/operations/operations";

import { useOperations } from "../../operations-store";
import type { OperationsGuideBoardRow } from "../../types";
import { daysRemainingLabel } from "../../utils";
import AssignGuideDialog from "../assign-guide-dialog";
import StatusDot from "../status-dot";
import { UI_ROW, UI_STACK, UI_TEXT } from "@/design-tokens";

const READINESS_LABELS: Record<string, string> = {
  READY: "Ready",
  AT_RISK: "At Risk",
  BLOCKED: "Blocked",
  NOT_STARTED: "Not Started",
};

/**
 * The people and day-of-travel execution layer. Run sheet generation,
 * manifest printing and emergency-contact export already exist per group on
 * `guide-operations-tab.tsx` — this board surfaces the cross-group gaps
 * (unassigned guide, missing WhatsApp group, missing emergency contact) and
 * hands off to that existing tooling rather than duplicating it.
 */
const GuidesBriefingsTab = () => {
  const router = useRouter();
  const { snapshot, can, guideOptions } = useOperations();
  const [assignTarget, setAssignTarget] = useState<OperationsGuideBoardRow | null>(null);

  if (snapshot.guideBoard.length === 0) {
    return <EmptyState title="No active groups" />;
  }

  return (
    <div className={UI_STACK.card}>
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {snapshot.guideBoard.map((g) => (
          <Card key={g.groupId} className="gap-3">
            <div>
              <p className={UI_TEXT.emphasis}>{g.groupName}</p>
              <p className={UI_TEXT.meta}>
                {daysRemainingLabel(g.daysUntilDeparture)} · {g.pilgrimCount} pilgrims
              </p>
            </div>

            <div className={UI_STACK.field}>
              <div className={`${UI_ROW.between} text-xs`}>
                <span className="text-muted-foreground">Primary Guide</span>
                <PersonChip name={g.primaryGuideName} />
              </div>
              <div className={`${UI_ROW.between} text-xs`}>
                <span className="text-muted-foreground">Backup Guide</span>
                <PersonChip name={g.backupGuideName} />
              </div>
              <div className={`${UI_ROW.between} text-xs`}>
                <span className="text-muted-foreground">WhatsApp Group</span>
                <StatusDot tone={g.hasWhatsappGroup ? "success" : "warning"} label={g.hasWhatsappGroup ? "Created" : "Missing"} />
              </div>
              <div className={`${UI_ROW.between} text-xs`}>
                <span className="text-muted-foreground">Emergency Contact</span>
                <StatusDot tone={g.hasEmergencyContact ? "success" : "danger"} label={g.hasEmergencyContact ? "Available" : "Missing"} />
              </div>
            </div>

            <div className={`${UI_ROW.between} pt-1`}>
              <StatusDot tone={readinessStatusTone(g.readinessStatus)} label={READINESS_LABELS[g.readinessStatus] ?? g.readinessStatus} />
              <div className={UI_ROW.tight}>
                {can.assignGuide && (
                  <Button variant="outline_without_border" size="sm" onClick={() => setAssignTarget(g)}>
                    Assign Guide
                  </Button>
                )}
                <Button variant="ghost" size="sm" onClick={() => router.push(`/departure-groups/${g.groupId}?tab=guide`)}>
                  Open
                </Button>
              </div>
            </div>
          </Card>
        ))}
      </div>

      <AssignGuideDialog
        group={assignTarget}
        guideOptions={guideOptions}
        open={assignTarget !== null}
        onClose={() => setAssignTarget(null)}
      />
    </div>
  );
};

export default GuidesBriefingsTab;
