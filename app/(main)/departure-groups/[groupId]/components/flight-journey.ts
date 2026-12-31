/** Text for the Add/Edit Flight sheet's journey section. */

import { differenceInCalendarDays, parseISO } from "date-fns";

/** A stop is a change of aircraft, so there is one fewer than there are segments. */
export function stopsLabel(segments: number): string {
  const stops = Math.max(0, segments - 1);
  if (stops === 0) return "Direct";
  return `${stops} stop${stops === 1 ? "" : "s"} · ${segments} segments`;
}

/**
 * `05:30 → 14:30`, with `+1` when it lands on a later day. Both values are
 * wall-clock `yyyy-MM-ddTHH:mm`; a missing one shows as a dash.
 */
export function legTimes(departureAt: string, arrivalAt: string): string {
  const clock = (value: string) => value.slice(11, 16) || "—";
  const days =
    departureAt && arrivalAt
      ? differenceInCalendarDays(
          parseISO(arrivalAt.slice(0, 10)),
          parseISO(departureAt.slice(0, 10)),
        )
      : 0;
  return `${clock(departureAt)} → ${clock(arrivalAt)}${days > 0 ? ` +${days}` : ""}`;
}

interface RequiredSegment {
  airline: string;
  flightNumber: string;
  destinationCode: string;
  departureAt: string;
  arrivalAt: string;
}

/**
 * Names of the required fields still to be filled, for the disabled Save
 * button. Mirrors `upsertFlightSchema`, which stays the authority on submit.
 */
export function missingFlightFields(
  flight: {
    airline: string;
    originCode: string;
    originName: string;
    destinationCode: string;
    destinationName: string;
    departureAt: string;
    arrivalAt: string;
  },
  newSegments: (RequiredSegment & { number: number })[],
): string[] {
  const blank = (value: string) => !value.trim();
  const notCode = (value: string) => value.trim().length !== 3;

  const missing = [
    blank(flight.airline) && "Airline",
    notCode(flight.originCode) && "Origin code",
    blank(flight.originName) && "Origin airport name",
    blank(flight.departureAt) && "Departure",
    notCode(flight.destinationCode) && "Destination code",
    blank(flight.destinationName) && "Destination airport name",
    blank(flight.arrivalAt) && "Arrival",
  ];
  for (const s of newSegments) {
    missing.push(
      blank(s.airline) && `Leg ${s.number} airline`,
      s.flightNumber.trim().length < 2 && `Leg ${s.number} flight number`,
      notCode(s.destinationCode) && `Leg ${s.number} landing code`,
      blank(s.departureAt) && `Leg ${s.number} departure`,
      blank(s.arrivalAt) && `Leg ${s.number} arrival`,
    );
  }
  return missing.filter((field): field is string => Boolean(field));
}
