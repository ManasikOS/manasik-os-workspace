"use client";

import { useLocale } from "next-intl";
import { useTranslations } from "next-intl";
import { useDataLabel } from "@/lib/i18n/use-data-label";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { TONE_CLASS } from "@/lib/ui/tone";
import { cn } from "@/lib/utils";
import { Compass, Plane, PlaneLanding, PlaneTakeoff, Plus } from "lucide-react";
import React from "react";

import { FlightStatusBadge } from "../../../components/status-badges";
import type { DepartureGroupFlight } from "../../../types";
import { formatDate, formatTime } from "../../../utils";
import styles from "./flight-boarding-pass.module.css";
import { UI_ROW, UI_STACK, UI_TEXT } from "@/design-tokens";

const LABEL_CLASS =
  "text-xs font-medium uppercase tracking-wider text-muted-foreground";

function Field({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className={`${UI_STACK.xxs} min-w-0`}>
      <span className={LABEL_CLASS}>{label}</span>
      <span className={`${UI_TEXT.bodyStrong} truncate tabular-nums`}>
        {value}
      </span>
    </div>
  );
}

/** One end of the route. Falls back to the airport name when no code is set. */
function Endpoint({
  label,
  code,
  name,
  at,
  className,
}: {
  label: string;
  code: string;
  name: string;
  at: string;
  className?: string;
}) {
  const locale = useLocale();
  return (
    <div className={cn("flex min-w-0 flex-col", className)}>
      <span className={LABEL_CLASS}>{label}</span>
      <span
        className={cn(
          "font-semibold tracking-tight text-foreground wrap-break-word",
          code ? "text-3xl sm:text-4xl" : "text-lg sm:text-2xl",
        )}
      >
        {code || name || "—"}
      </span>
      {code && (
        <span className={`${UI_TEXT.meta} max-w-full truncate`}>
          {name}
        </span>
      )}
      <span className="mt-2 text-lg font-semibold tabular-nums text-foreground">
        {formatTime(at)}
      </span>
      <span className={UI_TEXT.numberMuted}>
        {formatDate(at, locale)}
      </span>
    </div>
  );
}

/** False until both ends of the route have an airport code or a name. */
export function hasRoute(flight: DepartureGroupFlight): boolean {
  return Boolean(
    (flight.originAirportCode || flight.originAirportName) &&
    (flight.destinationAirportCode || flight.destinationAirportName),
  );
}

/**
 * A draft with no route has nothing to put on a ticket: its times are
 * placeholders, so prompt for the flight instead of showing them.
 */
function UnconfiguredFlight({
  flight,
  canManage,
  onEdit,
}: {
  flight: DepartureGroupFlight;
  canManage: boolean;
  onEdit: (flight: DepartureGroupFlight) => void;
}) {
  const say = useDataLabel();
  const name =
    say(flight.direction === "OUTBOUND" ? "Outbound Flight" : "Return Flight");
  const DirectionIcon =
    flight.direction === "OUTBOUND" ? PlaneTakeoff : PlaneLanding;

  return (
    <Card className="items-center gap-3 border-dashed border-border py-8 text-center">
      <DirectionIcon aria-hidden="true" className="size-6 text-primary" />
      <div className={UI_STACK.xs}>
        <h2 className="text-base font-semibold text-foreground">
          {name}{" "}{say("not configured yet")}
        </h2>
        <p className={UI_TEXT.meta}>
          {say("Add the route and schedule to create its boarding pass.")}
        </p>
      </div>
      {flight.notes && (
        <p className={cn("rounded-sm px-3 py-2 text-xs", TONE_CLASS.warning)}>
          {flight.notes}
        </p>
      )}
      {canManage && (
        <Button variant="secondary" size="sm" onClick={() => onEdit(flight)}>
          <Plus />{" "}{say("Configure")}{" "}{name}
        </Button>
      )}
    </Card>
  );
}

export default function FlightBoardingPass({
  flight,
  canManage,
  onEdit,
  onViewItinerary,
}: {
  flight: DepartureGroupFlight;
  canManage: boolean;
  onEdit: (flight: DepartureGroupFlight) => void;
  onViewItinerary: (flight: DepartureGroupFlight) => void;
}) {
  const locale = useLocale();
  const td = useTranslations("detail");
  const say = useDataLabel();
  const outbound = flight.direction === "OUTBOUND";
  const DirectionIcon = outbound ? PlaneTakeoff : PlaneLanding;
  const legs = flight.legs.slice().sort((a, b) => a.legOrder - b.legOrder);
  const stops = Math.max(0, legs.length - 1);
  const stopsLabel =
    stops === 0 ? say("Direct") : td("stops", { count: stops });
  const airline = [flight.airline, flight.flightNumber]
    .filter(Boolean)
    .join(" · ");

  if (flight.status === "DRAFT" && !hasRoute(flight)) {
    return (
      <UnconfiguredFlight
        flight={flight}
        canManage={canManage}
        onEdit={onEdit}
      />
    );
  }

  return (
    <article
      className={cn(
        "flex flex-col text-sm text-card-foreground lg:flex-row",
        styles.ticket,
      )}
      aria-label={outbound ? say("Outbound flight") : say("Return flight")}
    >
      {/* The pass */}
      <div
        className={cn(
          "flex min-w-0 flex-1 flex-col rounded-t-xl bg-card lg:rounded-l-xl lg:rounded-tr-none",
          styles.pass,
        )}
      >
        <header className="flex flex-wrap items-center justify-between gap-3 rounded-t-xl bg-primary/10 px-6 py-4 lg:rounded-tr-none">
          <div className="flex min-w-0 items-center gap-3">
            <DirectionIcon className="size-5 shrink-0 text-primary" />
            <div className="min-w-0">
              <h2 className="whitespace-nowrap text-base font-semibold text-foreground">
                {outbound ? say("Outbound Flight") : say("Return Flight")}
              </h2>
              <p className={`${UI_TEXT.meta} truncate`}>
                {airline}
              </p>
            </div>
          </div>
          <div className={UI_ROW.actions}>
            <FlightStatusBadge value={flight.status} />
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onViewItinerary(flight)}
            >
              <Compass />{" "}{say("Itinerary")}
            </Button>
            {canManage && (
              <Button variant="ghost" size="sm" onClick={() => onEdit(flight)}>
                {say("Edit Flight")}
              </Button>
            )}
          </div>
        </header>

        <div className={`${UI_STACK.page} px-6 py-5`}>
          <div className="grid grid-cols-[minmax(0,1fr)_minmax(2.5rem,0.6fr)_minmax(0,1fr)] items-center gap-3 sm:gap-6">
            <Endpoint
              label={say("From")}
              code={flight.originAirportCode}
              name={flight.originAirportName}
              at={flight.departureAt}
            />
            <div className={`${UI_STACK.xs} items-center`}>
              <div className="flex w-full items-center gap-2 text-muted-foreground">
                <span className="size-1.5 shrink-0 rounded-full border border-current" />
                <span className="flex-1 border-t border-dashed border-current/50" />
                <Plane className="size-5 shrink-0 rotate-45 text-primary" />
                <span className="flex-1 border-t border-dashed border-current/50" />
                <span className="size-1.5 shrink-0 rounded-full bg-current" />
              </div>
              <span className={LABEL_CLASS}>{stopsLabel}</span>
            </div>
            <Endpoint
              label={say("To")}
              code={flight.destinationAirportCode}
              name={flight.destinationAirportName}
              at={flight.arrivalAt}
              className="items-end text-right"
            />
          </div>

          <div className="grid grid-cols-2 gap-4 border-t border-border/60 pt-4 sm:grid-cols-3 xl:grid-cols-5">
            <Field
              label={say("Booking reference")}
              value={flight.bookingReference ?? "—"}
            />
            <Field label={say("Supplier / agent")} value={flight.supplierName ?? "—"} />
            <Field
              label={say("Ticketing deadline")}
              value={formatDate(flight.ticketingDeadline, locale)}
            />
            <Field label={say("Seats held")} value={flight.seatsHeld} />
            <Field
              label={say("Seat capacity")}
              value={flight.seatCapacity || "Not set"}
            />
          </div>

          {flight.status === "CONFIRMED" && flight.seatCapacity === 0 && (
            <p
              className={cn("rounded-sm px-3 py-2 text-xs", TONE_CLASS.warning)}
            >
              {say("Marked confirmed, but no seats are recorded for this flight.")}
            </p>
          )}

          {flight.notes && (
            <p
              className={cn("rounded-sm px-3 py-2 text-xs", TONE_CLASS.warning)}
            >
              {flight.notes}
            </p>
          )}

          {(legs.length > 0 || canManage) && (
            <div className={`${UI_STACK.sm} border-t border-border/60 pt-3`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className={UI_TEXT.meta}>
                  {legs.length > 0
                    ? say("Transit legs")
                    : say("Direct flight — no transit legs.")}
                </p>
                {canManage && (
                  <Button
                    variant="ghost"
                    size="xs"
                    onClick={() => onEdit(flight)}
                  >
                    <Plus />{" "}{say("Add Stop")}
                  </Button>
                )}
              </div>
              {legs.map((leg) => (
                <div
                  key={leg.id}
                  className={`${UI_STACK.xs} justify-between rounded-sm bg-muted/50 px-3 py-2.5 sm:flex-row sm:items-center`}
                >
                  <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
                    <span className={LABEL_CLASS}>{say("Leg")}{" "}{leg.legOrder}</span>
                    <span className={`${UI_TEXT.bodyStrong} tabular-nums`}>
                      {leg.originAirportCode} → {leg.destinationAirportCode}
                    </span>
                    <span className={UI_TEXT.meta}>
                      {leg.airline} {leg.flightNumber}
                    </span>
                  </div>
                  <div className={`${UI_TEXT.caption} flex flex-wrap items-center gap-x-4 gap-y-1 tabular-nums`}>
                    <span>
                      {formatTime(leg.departureAt)} →{" "}
                      {formatTime(leg.arrivalAt)}
                    </span>
                    {leg.transitDurationMinutes !== null && (
                      <span>
                        {say("Transit")}{" "}{Math.floor(leg.transitDurationMinutes / 60)}h{" "}
                        {leg.transitDurationMinutes % 60}m
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* The tear-off stub */}
      <div
        className={cn(
          "relative flex flex-col justify-between gap-5 rounded-b-xl bg-card px-6 py-5 lg:w-60 lg:shrink-0 lg:rounded-r-xl lg:rounded-bl-none",
          styles.stub,
        )}
      >
        {/* Perforation */}
        <span
          aria-hidden="true"
          className="absolute inset-x-4 top-0 border-t-2 border-dashed border-border lg:inset-x-auto lg:inset-y-4 lg:left-0 lg:border-t-0 lg:border-l-2"
        />
        <div className={UI_STACK.xxs}>
          <span className={LABEL_CLASS}>{say("PNR")}</span>
          <span
            className={cn(
              "break-all text-2xl font-semibold tracking-wide tabular-nums",
              flight.pnr ? "text-foreground" : "text-muted-foreground",
            )}
          >
            {flight.pnr ?? say("Not issued")}
          </span>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <Field label={say("Cabin class")} value={flight.cabinClass} />
          <Field
            label={say("Seats ticketed")}
            value={
              flight.seatCapacity
                ? `${flight.seatsTicketed} / ${flight.seatCapacity}`
                : flight.seatsTicketed
            }
          />
        </div>
      </div>
    </article>
  );
}
