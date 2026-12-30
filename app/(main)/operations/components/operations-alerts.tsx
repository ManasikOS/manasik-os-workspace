"use client";

import { AlertTriangle } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { TONE_CLASS, TONE_TEXT, type Tone } from "@/lib/ui/tone";

import { MAX_CRITICAL_ALERTS } from "@/lib/data/operations/operations-copy";

import type { OperationsBlocker } from "../types";
import { daysRemainingLabel, formatDateTime } from "../utils";
import SectionHeading from "@/components/shared/section-heading";

const URGENCY_TONE: Record<OperationsBlocker["urgency"], Tone> = {
  CRITICAL: "danger",
  WARNING: "warning",
};

/** Directly below the KPIs. Every group blocker, most urgent first; the top few show until
 *  the full queue is opened. Each links to the records that resolve it. */
const OperationsAlerts = ({ alerts }: { alerts: OperationsBlocker[] }) => {
  const [showAll, setShowAll] = useState(false);

  if (alerts.length === 0) return null;
  const shown = showAll ? alerts : alerts.slice(0, MAX_CRITICAL_ALERTS);

  return (
    <Card className="gap-5">
      <SectionHeading title={`Critical Operations Alerts (${alerts.length})`} />
      <div className="flex flex-col gap-3">
        {shown.map((alert) => {
          const tone = URGENCY_TONE[alert.urgency];
          return (
            <div
              key={alert.id}
              className={cn("flex flex-wrap items-start justify-between gap-3 rounded-md p-3", TONE_CLASS[tone])}
            >
              <div className="flex min-w-0 flex-1 items-start gap-2.5">
                <AlertTriangle className={cn("size-4 shrink-0 mt-0.5", TONE_TEXT[tone])} />
                <div className="min-w-0">
                  <p className="text-sm font-medium text-foreground">
                    {alert.groupName} · {daysRemainingLabel(alert.daysUntilDeparture)}
                  </p>
                  <p className="text-xs text-muted-foreground">{alert.message}</p>
                  <p className="text-[11px] text-muted-foreground">
                    {alert.dueAt
                      ? `${alert.overdue ? "Overdue since" : "Due"} ${formatDateTime(alert.dueAt)}`
                      : "No deadline recorded"}
                    {" · "}
                    {alert.owner ? `Owner: ${alert.owner}` : "No owner"}
                    {" · "}
                    {alert.affectedLabel}
                  </p>
                  {alert.nextStep && <p className="text-[11px] text-foreground">Next: {alert.nextStep}</p>}
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <Button variant="ghost" size="sm" render={<Link href={`/departure-groups/${alert.groupId}`} />}>
                  Open Group
                </Button>
                <Button variant="outline_without_border" size="sm" render={<Link href={alert.href} />}>
                  {alert.actionLabel}
                </Button>
              </div>
            </div>
          );
        })}
      </div>
      {alerts.length > MAX_CRITICAL_ALERTS && (
        <Button variant="ghost" size="sm" className="self-start" onClick={() => setShowAll((value) => !value)}>
          {showAll ? "Show fewer" : `Show all ${alerts.length} alerts`}
        </Button>
      )}
    </Card>
  );
};

export default OperationsAlerts;
