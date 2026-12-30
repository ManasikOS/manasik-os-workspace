"use client";

import type { ReactNode } from "react";
import { ArrowRight, CalendarClock, ChevronDown, ClipboardCheck, Info, UsersRound, type LucideIcon } from "lucide-react";

import SectionHeading from "@/components/shared/section-heading";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ToneBadge } from "@/components/ui/tone-badge";
import { ProgressBar } from "../../components/status-badges";
import { TONE_CLASS, TONE_STAT_CARD, TONE_TEXT, type Tone } from "@/lib/ui/tone";
import { cn } from "@/lib/utils";

import type {
  DepartureForecast,
  DepartureForecastStatus,
  DepartureGroupForecasts,
} from "../../types";
import { formatDate, formatDateTime } from "../../utils";

const STATUS: Record<DepartureForecastStatus, { label: string; tone: Tone }> = {
  ON_PACE: { label: "On pace", tone: "success" },
  AT_RISK: { label: "At risk", tone: "warning" },
  UNCERTAIN: { label: "Uncertain", tone: "warning" },
  INSUFFICIENT_HISTORY: { label: "Limited history", tone: "neutral" },
  TARGET_MET: { label: "Target reached", tone: "success" },
  CUTOFF_PASSED: { label: "Cutoff passed", tone: "neutral" },
  NO_CUTOFF: { label: "Decision date needed", tone: "neutral" },
  NO_TARGET: { label: "Target needed", tone: "neutral" },
  SALES_PAUSED: { label: "Sales paused", tone: "neutral" },
};

function ForecastCard({
  title,
  icon: Icon,
  accent,
  remainingLabel,
  forecast,
  progressLabel,
  cutoffLabel,
  eventLabel,
  activityBasis,
  reasons,
  statusDetail,
  action,
}: {
  title: string;
  icon: LucideIcon;
  accent: Tone;
  remainingLabel: string;
  forecast: DepartureForecast;
  progressLabel: string;
  cutoffLabel: string | null;
  eventLabel: string;
  activityBasis: string;
  reasons?: string[];
  statusDetail?: string;
  action?: ReactNode;
}) {
  const { observations, projection, status } = forecast;
  const { weeklyCounts, eventCount, latestAt, missingDates } = observations;
  const weekCount = weeklyCounts.length;

  const remaining = Math.max(0, forecast.target - forecast.current);
  const hasTarget = forecast.target > 0;
  const progress = hasTarget ? Math.min(100, forecast.current / forecast.target * 100) : 0;
  const observationLabel = weekCount > 0
    ? eventCount + " " + eventLabel + (eventCount === 1 ? "" : "s") +
      " recorded in " + weekCount + " full week" + (weekCount === 1 ? "" : "s")
    : "Less than one full week of activity";

  return (
    <Card className="h-full gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <div className={cn("flex size-9 shrink-0 items-center justify-center rounded-lg", TONE_CLASS[accent])}>
            <Icon className="size-[18px]" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-foreground">{title}</h3>
            {cutoffLabel && <p className="mt-0.5 text-xs text-muted-foreground">{cutoffLabel}</p>}
          </div>
        </div>
        <ToneBadge tone={STATUS[status].tone} label={STATUS[status].label} />
      </div>

      <div className={cn("space-y-3 rounded-lg px-4 py-3.5", TONE_STAT_CARD[accent])}>
        <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
          <div>
            <p className="flex flex-wrap items-baseline gap-x-1.5 text-sm text-muted-foreground">
              <strong className="text-4xl font-semibold leading-none tabular-nums tracking-tight text-foreground">
                {forecast.current}
              </strong>
              {hasTarget && <span className="font-medium tabular-nums">of {forecast.target}</span>}
            </p>
            <p className="mt-1 text-xs font-medium text-muted-foreground">{progressLabel}</p>
          </div>
          {hasTarget && (
            <span className={cn("text-xs font-medium tabular-nums", TONE_TEXT[accent])}>
              {remaining > 0 ? remaining + " " + remainingLabel : "Target reached"}
            </span>
          )}
        </div>
        {hasTarget && <ProgressBar percent={progress} tone={accent} />}
      </div>

      {projection ? (
        <div className="grid grid-cols-2 items-start gap-3 rounded-lg border border-border/60 px-4 py-3">
          <div>
            <p className="text-xs text-muted-foreground">Projected by cutoff</p>
            <p className="mt-0.5 text-2xl font-semibold leading-tight tabular-nums tracking-tight">{projection.typical}</p>
            <p className="text-xs text-muted-foreground">At recent pace</p>
          </div>
          <div className="border-l border-border/60 pl-3">
            <p className="text-xs text-muted-foreground">Scenario range</p>
            <p className="mt-0.5 text-2xl font-semibold leading-tight tabular-nums tracking-tight">{projection.slow}–{projection.fast}</p>
            <p className={cn("text-xs", projection.uncertainty === "HIGH" ? TONE_TEXT.warning : "text-muted-foreground")}>
              {projection.uncertainty === "HIGH" ? "High" : "Moderate"} uncertainty
            </p>
          </div>
        </div>
      ) : (statusDetail || status === "INSUFFICIENT_HISTORY") && (
        <div className="flex items-start gap-2.5 rounded-lg bg-muted/35 px-3.5 py-3 text-xs text-muted-foreground">
          <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
          <p>{statusDetail ?? "There’s too little recent activity to estimate a pace yet."}</p>
        </div>
      )}

      {reasons && reasons.length > 0 && (
        <ul aria-label="Factors affecting this forecast" className="flex flex-wrap gap-1.5">
          {reasons.map((reason) => (
            <li key={reason} className="rounded-md bg-muted/50 px-2 py-1 text-xs font-medium text-muted-foreground">{reason}</li>
          ))}
        </ul>
      )}

      <div className="mt-auto border-t border-border/60 pt-3">
        <details className="group/basis text-xs text-muted-foreground">
          <summary className="flex w-fit cursor-pointer list-none items-center gap-1.5 font-medium text-foreground hover:text-primary [&::-webkit-details-marker]:hidden">
            <ChevronDown className="size-3.5 transition-transform group-open/basis:rotate-180" aria-hidden="true" />
            Forecast basis
          </summary>
          <div className="mt-2 space-y-2 pl-5 leading-relaxed">
            <p>{observationLabel}</p>
            <p>
              Latest recorded {eventLabel}{" "}
              {latestAt ? <time dateTime={latestAt}>{formatDateTime(latestAt)}</time> : "unavailable"}
            </p>
            <p>{activityBasis}</p>
            {weekCount > 0 && <p>Counts by week, oldest first · {weeklyCounts.join(" · ")}</p>}
            {missingDates > 0 && (
              <p>{missingDates} current {eventLabel}{missingDates === 1 ? " has" : "s have"} no usable timestamp for this group.</p>
            )}
            <p>
              The estimate extends the recent weekly average to the cutoff. The range shows slower and faster
              scenarios, based on the observed weeks and at least half to one-and-a-half times the average pace.
              Capacity or checklist size caps the result.
            </p>
            <p>At least three dated events in complete weeks are needed. Longer projections, uneven activity, missing dates, and unresolved dependencies raise uncertainty.</p>
          </div>
        </details>
        {action && <div className="mt-3">{action}</div>}
      </div>
    </Card>
  );
}

export default function DepartureForecastCards({
  forecasts,
  onEditDecision,
  onOpenReadiness,
}: {
  forecasts: DepartureGroupForecasts;
  onEditDecision?: () => void;
  onOpenReadiness: () => void;
}) {
  const { asOf, minimumSize, readiness } = forecasts;
  const readinessRisks = [
    readiness.outboundDateMismatch ? "Outbound flight and group departure dates differ" : null,
    readiness.blocked > 0 ? readiness.blocked + " blocked" : null,
    readiness.overdue > 0 ? readiness.overdue + " overdue" : null,
    readiness.dueAfterCutoff > 0 ? readiness.dueAfterCutoff + " due after departure" : null,
    readiness.unscheduled > 0 ? readiness.unscheduled + " without a due date" : null,
  ].filter((label): label is string => label !== null);

  const minimumDetail = minimumSize.status === "NO_CUTOFF"
    ? "Choose when you’ll decide whether the group can go ahead. We’ll estimate confirmations by that date."
    : minimumSize.status === "NO_TARGET" ? "Set a minimum group size to forecast against."
    : minimumSize.status === "SALES_PAUSED"
      ? "Booking pace will be projected when this departure is open for sales."
      : minimumSize.status === "CUTOFF_PASSED" ? "The decision window has closed. These are the current confirmed numbers."
      : undefined;
  const readinessDetail = readiness.status === "NO_TARGET"
    ? "This departure has no applicable required checklist items."
    : readiness.status === "CUTOFF_PASSED" ? "The departure window has closed. Review any requirements still open."
    : undefined;

  return (
    <section className="space-y-3" aria-label="Departure forecasts">
      <SectionHeading
        title="Departure forecasts"
        act={
          <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <CalendarClock className="size-3.5" aria-hidden="true" />
            <span>Calculated <time dateTime={asOf}>{formatDateTime(asOf)}</time></span>
          </span>
        }
      />
      <div className="grid gap-4 lg:grid-cols-2">
        <ForecastCard
          title="Minimum group size"
          icon={UsersRound}
          accent="brand"
          remainingLabel="still needed"
          forecast={minimumSize}
          progressLabel="confirmed travellers"
          eventLabel="booking confirmation"
          cutoffLabel={minimumSize.cutoffAt
            ? "Decision date · " + formatDate(minimumSize.cutoffAt) + " · end of day (Colombo)"
            : null}
          activityBasis="Weekly counts are travellers on currently confirmed bookings, grouped by their recorded confirmation dates. Cancellations, conversions from holds, and changes in sales demand can shift the outcome."
          reasons={minimumSize.heldOrPending ? [minimumSize.heldOrPending + " held or deposit pending"] : undefined}
          statusDetail={minimumDetail}
          action={onEditDecision && (
            <Button size="sm" variant="outline" onClick={onEditDecision}>
              {minimumSize.target <= 0 ? "Set minimum group size"
                : minimumSize.cutoffAt ? "Edit decision date" : "Set decision date"}
              <ArrowRight className="size-3.5" aria-hidden="true" />
            </Button>
          )}
        />
        <ForecastCard
          title="Required items before departure"
          icon={ClipboardCheck}
          accent="info"
          remainingLabel="still to clear"
          forecast={readiness}
          progressLabel="required items complete"
          eventLabel="required item completion"
          cutoffLabel={readiness.cutoffAt
            ? (readiness.usesOutboundTime ? "Outbound flight" : "Start of departure day (Colombo)") +
              " · " + formatDateTime(readiness.cutoffAt)
            : null}
          activityBasis="Weekly counts are applicable required items still complete with a recorded completion date. Outstanding supplier, visa and other dependencies can change how quickly the remaining items are cleared."
          reasons={readinessRisks}
          statusDetail={readinessDetail}
          action={<Button size="sm" variant="outline" onClick={onOpenReadiness}>Review readiness <ArrowRight className="size-3.5" aria-hidden="true" /></Button>}
        />
      </div>
    </section>
  );
}
