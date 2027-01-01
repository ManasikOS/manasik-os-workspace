"use client";

import { useLocale } from "next-intl";
import { useTranslations } from "next-intl";
import { useDataLabel } from "@/lib/i18n/use-data-label";
import type { ReactNode } from "react";
import { ArrowUpRight, CalendarClock, ChevronDown } from "lucide-react";

import SectionHeading from "@/components/shared/section-heading";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ProgressBar } from "../../components/status-badges";
import { TONE_TEXT, type Tone } from "@/lib/ui/tone";
import { cn } from "@/lib/utils";

import type {
  DepartureForecast,
  DepartureForecastStatus,
  DepartureGroupForecasts,
} from "../../types";
import { formatDate, formatDateTime, formatShortDate, formatTime } from "../../utils";
import { UI_ICON, UI_ROW, UI_STACK, UI_TEXT } from "@/design-tokens";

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

function ForecastColumn({
  title,
  accent,
  remainingLabel,
  forecast,
  progressLabel,
  cutoffLabel,
  metadata,
  statusDetail,
  action,
}: {
  title: string;
  accent: Tone;
  remainingLabel: string;
  forecast: DepartureForecast;
  progressLabel: string;
  cutoffLabel: string | null;
  metadata: string[];
  statusDetail?: string;
  action?: ReactNode;
}) {
  const say = useDataLabel();
  const { projection, status } = forecast;
  const { label, tone } = STATUS[status];

  const remaining = Math.max(0, forecast.target - forecast.current);
  const hasTarget = forecast.target > 0;
  const progress = hasTarget ? Math.min(100, forecast.current / forecast.target * 100) : 0;
  const helper = statusDetail ?? (!projection && status === "INSUFFICIENT_HISTORY"
    ? say("There’s too little recent activity to estimate a pace yet.")
    : undefined);

  return (
    // The two rows are shared with the other column, so both numbers line up however long a title runs.
    <div className="flex min-w-0 flex-col gap-3 px-6 py-5 md:row-span-2 md:grid md:grid-rows-subgrid">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className={UI_TEXT.emphasis}>{say(title)}</h3>
          {cutoffLabel && <p className={`${UI_TEXT.meta} mt-0.5`}>{cutoffLabel}</p>}
        </div>
        <p className={cn("shrink-0 text-xs font-medium", tone === "neutral" ? "text-muted-foreground" : TONE_TEXT[tone])}>
          {say(label)}
        </p>
      </div>

      <div className={`${UI_STACK.md} grow`}>
        <div className={UI_STACK.sm}>
          <p className={`${UI_TEXT.bodyMuted} flex flex-wrap items-baseline gap-x-1.5`}>
            <strong className="text-3xl font-semibold leading-none tabular-nums tracking-tight text-foreground">
              {forecast.current}
            </strong>
            {hasTarget && <span className="tabular-nums">{say("of")}{" "}{forecast.target}</span>}
            <span>{say(progressLabel)}</span>
          </p>
          {hasTarget && <ProgressBar percent={progress} tone={accent} />}
        </div>

        {helper && <p className={UI_TEXT.meta}>{say(helper)}</p>}

        {projection && (
          <p className={`${UI_TEXT.meta} tabular-nums`}>
            {say("Projected by cutoff")}{" "}<strong className="font-semibold text-foreground">{projection.typical}</strong>
            {" · "}{say("range")}{" "}{projection.slow}–{projection.fast}
            {" · "}
            <span className={projection.uncertainty === "HIGH" ? TONE_TEXT.warning : undefined}>
              {projection.uncertainty === "HIGH" ? say("High") : say("Moderate")}{" "}{say("uncertainty")}
            </span>
          </p>
        )}

        {(hasTarget || metadata.length > 0) && (
          <p className={`${UI_TEXT.meta} tabular-nums`}>
            {hasTarget && (
              <span className={cn("font-medium", TONE_TEXT[accent])}>
                {remaining > 0 ? remaining + " " + say(remainingLabel) : say("Target reached")}
              </span>
            )}
            {hasTarget && metadata.length > 0 && " · "}
            {metadata.map(say).join(" · ")}
          </p>
        )}

        {action && <div className="mt-auto">{action}</div>}
      </div>
    </div>
  );
}

/** How one side of the forecast was worked out, for the shared "Forecast basis" toggle. */
function ForecastBasis({
  title,
  forecast,
  eventLabel,
  activityBasis,
}: {
  title: string;
  forecast: DepartureForecast;
  eventLabel: string;
  activityBasis: string;
}) {
  const locale = useLocale();
  const td = useTranslations("detail");
  const say = useDataLabel();
  const { weeklyCounts, eventCount, latestAt, missingDates } = forecast.observations;
  const weekCount = weeklyCounts.length;

  return (
    <div className={UI_STACK.sm}>
      <h4 className={UI_TEXT.label}>{say(title)}</h4>
      <p>
        {weekCount > 0
          ? td("recorded", { events: eventCount, event: say(eventLabel), weeks: weekCount })
          : say("Less than one full week of activity")}
      </p>
      <p>
        {td("latestRecorded", { event: say(eventLabel) })}{" "}
        {latestAt ? <time dateTime={latestAt}>{formatDateTime(latestAt, locale)}</time> : say("unavailable")}
      </p>
      <p>{say(activityBasis)}</p>
      {weekCount > 0 && <p>{say("Counts by week, oldest first ·")}{" "}{weeklyCounts.join(" · ")}</p>}
      {missingDates > 0 && (
        <p>{td("missingDates", { count: missingDates, event: say(eventLabel) })}</p>
      )}
    </div>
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
  const locale = useLocale();
  const say = useDataLabel();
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
    <section className={UI_STACK.md} aria-label={say("Departure forecasts")}>
      <SectionHeading
        title={say("Departure forecasts")}
        act={
          <span className={`${UI_TEXT.meta} ${UI_ROW.icon}`}>
            <CalendarClock className={UI_ICON.sm} aria-hidden="true" />
            <span>{say("Calculated")}{" "}<time dateTime={asOf}>{formatDateTime(asOf, locale)}</time></span>
          </span>
        }
      />
      <Card className="gap-0 p-0">
        <div className="grid divide-y divide-border/60 md:grid-cols-2 md:grid-rows-[auto_1fr] md:divide-x md:divide-y-0">
          <ForecastColumn
            title={say("Minimum group size")}
            accent="brand"
            remainingLabel="still needed"
            forecast={minimumSize}
            progressLabel="confirmed travellers"
            cutoffLabel={minimumSize.cutoffAt
              ? "Decision date · " + formatDate(minimumSize.cutoffAt, locale) + " · end of day (Colombo)"
              : null}
            metadata={[minimumSize.heldOrPending + " held or deposit pending"]}
            statusDetail={minimumDetail}
            action={onEditDecision && (
              <Button size="sm" variant="link" className="px-0" onClick={onEditDecision}>
                {minimumSize.target <= 0 ? say("Set minimum group size")
                  : minimumSize.cutoffAt ? say("Edit decision date") : say("Set decision date")}
                <ArrowUpRight className={UI_ICON.sm} aria-hidden="true" />
              </Button>
            )}
          />
          <ForecastColumn
            title={say("Required items before departure")}
            accent="info"
            remainingLabel="still to clear"
            forecast={readiness}
            progressLabel="required items complete"
            cutoffLabel={readiness.cutoffAt
              ? say(readiness.usesOutboundTime ? "Outbound flight" : "Start of departure day (Colombo)") +
                " · " + formatShortDate(readiness.cutoffAt, locale) + " · " + formatTime(readiness.cutoffAt)
              : null}
            metadata={readinessRisks}
            statusDetail={readinessDetail}
            action={
              <Button size="sm" variant="link" className="px-0" onClick={onOpenReadiness}>
                {say("Review readiness")}{" "}<ArrowUpRight className={UI_ICON.sm} aria-hidden="true" />
              </Button>
            }
          />
        </div>

        <details className={`${UI_TEXT.meta} group/basis border-t border-border/60 px-6 py-3`}>
          <summary className="flex w-fit cursor-pointer list-none items-center gap-1.5 font-medium text-foreground hover:text-primary [&::-webkit-details-marker]:hidden">
            <ChevronDown className={`${UI_ICON.sm} transition-transform group-open/basis:rotate-180`} aria-hidden="true" />
            {say("Forecast basis")}
          </summary>
          <div className="mt-3 grid gap-5 leading-relaxed md:grid-cols-2">
            <ForecastBasis
              title={say("Minimum group size")}
              forecast={minimumSize}
              eventLabel="booking confirmation"
              activityBasis="Weekly counts are travellers on currently confirmed bookings, grouped by their recorded confirmation dates. Held and deposit-pending travellers are not counted as confirmed. Cancellations, conversions from holds, and changes in sales demand can shift the outcome."
            />
            <ForecastBasis
              title={say("Required items before departure")}
              forecast={readiness}
              eventLabel="required item completion"
              activityBasis="Weekly counts are applicable required items still complete with a recorded completion date. Outstanding supplier, visa and other dependencies can change how quickly the remaining items are cleared."
            />
          </div>
          <div className={`${UI_STACK.sm} mt-3 leading-relaxed`}>
            <p>
              {say("The estimate extends the recent weekly average to the cutoff. The range shows slower and faster scenarios, based on the observed weeks and at least half to one-and-a-half times the average pace. Capacity or checklist size caps the result.")}
            </p>
            <p>{say("At least three dated events in complete weeks are needed. Longer projections, uneven activity, missing dates, and unresolved dependencies raise uncertainty.")}</p>
          </div>
        </details>
      </Card>
    </section>
  );
}
