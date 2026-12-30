"use client";

import { ArrowRight, ChevronDown } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import SectionHeading from "@/components/shared/section-heading";
import { UI_ICON, UI_ROW, UI_TEXT } from "@/design-tokens";
import { MAX_CRITICAL_ALERTS } from "@/lib/data/operations/operations-copy";
import { TONE_BAR } from "@/lib/ui/tone";
import { cn } from "@/lib/utils";

import { formatShortDate } from "../../departure-groups/utils";
import type { OperationsBlocker } from "../types";

/** Directly below the KPIs. Every group blocker, most urgent first; the top few show until
 *  the full queue is opened. The row opens the group, the arrow opens the records that resolve it. */
const OperationsAlerts = ({ alerts }: { alerts: OperationsBlocker[] }) => {
  const [showAll, setShowAll] = useState(false);

  if (alerts.length === 0) return null;
  const shown = showAll ? alerts : alerts.slice(0, MAX_CRITICAL_ALERTS);

  return (
    <Card className="gap-3">
      <SectionHeading title={`Critical Operations Alerts (${alerts.length})`} />
      <ol className="divide-y divide-border/40">
        {shown.map((alert) => {
          // With nobody assigned, `owner` falls back to the responsible role.
          const owner = alert.owner && alert.owner !== alert.domain ? alert.owner : "Unassigned";
          const due = alert.dueAt
            ? `${alert.overdue ? "Overdue since" : "Due"} ${formatShortDate(alert.dueAt)}`
            : "No deadline";
          return (
            <li key={alert.id} className="group/row -mx-2 flex items-center justify-between gap-3 rounded-sm px-2 py-2 hover:bg-muted/50">
              <Link
                href={`/departure-groups/${alert.groupId}`}
                className="min-w-0 flex-1 rounded-sm focus-visible:outline-2 focus-visible:outline-primary"
              >
                <span className={UI_ROW.default}>
                  <span
                    aria-hidden="true"
                    className={cn("size-1.5 shrink-0 rounded-full", TONE_BAR[alert.urgency === "CRITICAL" ? "danger" : "warning"])}
                  />
                  <span className={`${UI_TEXT.bodyStrong} min-w-0 sm:truncate`}>
                    {alert.groupName} · {alert.title}
                  </span>
                  <span className="shrink-0 rounded-sm bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                    {alert.domain === "OPERATIONS" ? "OPS" : alert.domain}
                  </span>
                </span>
                <span className={`${UI_TEXT.meta} mt-0.5 block pl-3.5 tabular-nums`}>
                  {due} · {owner}
                </span>
              </Link>
              <Button
                variant="ghost"
                size="sm"
                className="shrink-0 text-muted-foreground group-hover/row:bg-card group-hover/row:text-foreground"
                aria-label={alert.actionLabel}
                render={<Link href={alert.href} />}
              >
                <span className="hidden sm:inline">{alert.actionLabel}</span>
                <ArrowRight className={UI_ICON.sm} />
              </Button>
            </li>
          );
        })}
      </ol>
      {alerts.length > MAX_CRITICAL_ALERTS && (
        <Button
          variant="ghost"
          size="xs"
          className="-ml-2 self-start text-muted-foreground"
          aria-expanded={showAll}
          onClick={() => setShowAll((value) => !value)}
        >
          {showAll ? "Show fewer" : `Show all ${alerts.length} alerts`}
          <ChevronDown className={cn(UI_ICON.sm, showAll && "rotate-180")} />
        </Button>
      )}
    </Card>
  );
};

export default OperationsAlerts;
