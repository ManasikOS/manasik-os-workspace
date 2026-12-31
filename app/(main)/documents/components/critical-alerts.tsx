"use client";

import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { TONE_BAR, type Tone } from "@/lib/ui/tone";
import { UI_ICON, UI_ROW, UI_TEXT } from "@/design-tokens";

import type { CriticalAlert, DocumentQueue } from "../types";

interface CriticalAlertsProps {
  alerts: CriticalAlert[];
  onOpen: (alert: CriticalAlert) => void;
}

const ALERT_SEVERITY_TONE: Record<CriticalAlert["severity"], Tone> = {
  critical: "danger",
  warning: "warning",
};

/** 3–5 severe issues, directly below the KPIs. Every alert opens a precise
 *  filtered queue rather than a generic document list. */
const CriticalAlerts = ({ alerts, onOpen }: CriticalAlertsProps) => {
  if (alerts.length === 0) return null;

  return (
    <Card className="gap-0 py-2">
      <ul aria-label="Critical document alerts" className="divide-y divide-border/40">
        {alerts.map((alert) => (
          <li key={alert.id} className={`${UI_ROW.split} py-1.5`}>
            <p className={`${UI_ROW.default} min-w-0`}>
              <span
                aria-hidden
                className={cn("size-1.5 shrink-0 rounded-full", TONE_BAR[ALERT_SEVERITY_TONE[alert.severity]])}
              />
              <span className="sr-only">{alert.severity === "critical" ? "Critical: " : "Warning: "}</span>
              <span>
                <span className={UI_TEXT.bodyStrong}>{alert.title}</span>
                <span className={UI_TEXT.meta}> · {alert.detail}</span>
              </span>
            </p>
            <Button
              variant="ghost"
              size="sm"
              className="shrink-0 text-muted-foreground hover:text-foreground"
              onClick={() => onOpen(alert)}
            >
              {alert.actionLabel}
              <ArrowRight className={UI_ICON.sm} />
            </Button>
          </li>
        ))}
      </ul>
    </Card>
  );
};

export type { CriticalAlert };
export default CriticalAlerts;

export function queueForAlert(alert: CriticalAlert): DocumentQueue {
  return (alert.queue as DocumentQueue) ?? "All Documents";
}
