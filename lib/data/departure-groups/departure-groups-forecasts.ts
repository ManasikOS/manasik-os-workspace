import type {
  DepartureForecast,
  DepartureForecastStatus,
  DepartureGroupForecasts,
} from "@/app/(main)/departure-groups/types";
import { colomboDayBounds, colomboDayKey } from "@/lib/date";
import type {
  DepartureGroupBookingRow,
  DepartureGroupFlightRow,
  DepartureGroupReadinessItemRow,
  DepartureGroupRow,
} from "@/lib/types/departure-groups";

const DAY = 86_400_000;
const WEEK = 7 * DAY;
const MAX_WEEKS = 4;
const MIN_EVENTS = 3;

interface ActivityEvent {
  at: string | null | undefined;
  units: number;
}

function observe(events: ActivityEvent[], createdAt: string, now: number): DepartureForecast["observations"] {
  const created = Date.parse(createdAt);
  const weeks = Number.isFinite(created)
    ? Math.max(0, Math.min(MAX_WEEKS, Math.floor((now - created) / WEEK)))
    : 0;
  const start = now - weeks * WEEK;
  const weeklyCounts = Array<number>(weeks).fill(0);
  let eventCount = 0;
  let missingDates = 0;
  let latestAt: number | null = null;

  for (const event of events) {
    const timestamp = Date.parse(event.at ?? "");
    if (!Number.isFinite(timestamp) || timestamp < created || timestamp > now) {
      missingDates++;
      continue;
    }
    latestAt = Math.max(latestAt ?? timestamp, timestamp);
    if (weeks === 0 || timestamp < start) continue;
    const index = Math.min(weeks - 1, Math.floor((timestamp - start) / WEEK));
    weeklyCounts[index] += event.units;
    eventCount++;
  }

  return {
    weeklyCounts,
    eventCount,
    latestAt: latestAt === null ? null : new Date(latestAt).toISOString(),
    missingDates,
  };
}

function forecast({
  current,
  target,
  cutoff,
  observations,
  now,
  ceiling,
  salesPaused = false,
  blocked = false,
  incompleteSchedule = false,
}: {
  current: number;
  target: number;
  cutoff: number | null;
  observations: DepartureForecast["observations"];
  now: number;
  ceiling: number;
  salesPaused?: boolean;
  blocked?: boolean;
  incompleteSchedule?: boolean;
}): DepartureForecast {
  const base = {
    current,
    target,
    cutoffAt: cutoff === null ? null : new Date(cutoff).toISOString(),
    observations,
    projection: null,
  };
  if (target <= 0) return { ...base, status: "NO_TARGET" };
  if (cutoff !== null && cutoff <= now) return { ...base, status: "CUTOFF_PASSED" };
  if (current >= target) return { ...base, status: "TARGET_MET" };
  if (cutoff === null) return { ...base, status: "NO_CUTOFF" };
  if (salesPaused) return { ...base, status: "SALES_PAUSED" };

  const { weeklyCounts, eventCount, latestAt, missingDates } = observations;
  if (eventCount < MIN_EVENTS) return { ...base, status: "INSUFFICIENT_HISTORY" };

  const average = weeklyCounts.reduce((sum, count) => sum + count, 0) / weeklyCounts.length;
  const remainingWeeks = (cutoff - now) / WEEK;
  // Use the observed range, widened to at least half to one-and-a-half times
  // average pace. The outputs are scenarios, with no probabilities attached.
  const projectAt = (weeklyRate: number) => Math.min(ceiling, current + Math.floor(weeklyRate * remainingWeeks));
  const slow = projectAt(Math.min(...weeklyCounts, average * 0.5));
  const typical = projectAt(average);
  const fast = projectAt(Math.max(...weeklyCounts, average * 1.5));
  const highUncertainty = weeklyCounts.length < 3 || remainingWeeks > weeklyCounts.length || eventCount < 5 ||
    weeklyCounts.includes(0) || missingDates > 0 || blocked || incompleteSchedule ||
    (latestAt !== null && now - Date.parse(latestAt) > WEEK);
  const status: DepartureForecastStatus = blocked || fast < target
    ? "AT_RISK"
    : slow >= target && !highUncertainty ? "ON_PACE" : "UNCERTAIN";

  return {
    ...base,
    status,
    projection: { slow, typical, fast, uncertainty: highUncertainty ? "HIGH" : "MODERATE" },
  };
}

export function buildDepartureGroupForecasts(
  group: DepartureGroupRow,
  bookings: DepartureGroupBookingRow[],
  readiness: DepartureGroupReadinessItemRow[],
  recordedCompletions: ReadonlyMap<string, string | null>,
  flights: DepartureGroupFlightRow[],
  now: number,
): DepartureGroupForecasts | null {
  if (group.archived || !["PLANNING", "PREPARING", "READY_TO_DEPART"].includes(group.group_status)) return null;

  const confirmed = bookings.filter((booking) => booking.booking_status === "CONFIRMED");
  const current = confirmed.reduce((sum, booking) => sum + booking.traveller_count, 0);
  const heldOrPending = bookings
    .filter((booking) => booking.booking_status === "HELD" || booking.booking_status === "DEPOSIT_PENDING")
    .reduce((sum, booking) => sum + booking.traveller_count, 0);
  const decision = group.minimum_size_decision_date
    ? colomboDayBounds(group.minimum_size_decision_date).end.getTime()
    : NaN;

  const required = readiness.filter((item) => item.required && item.status !== "NOT_REQUIRED");
  const complete = required.filter((item) => item.status === "COMPLETE");
  const open = required.filter((item) => item.status !== "COMPLETE");
  const outbound = flights.find((flight) =>
    flight.direction === "OUTBOUND" && flight.status !== "CANCELLED",
  );
  const outboundAt = Date.parse(outbound?.departure_at ?? "");
  const plannedStart = colomboDayBounds(group.departure_date).start.getTime();
  const hasOutboundTime = Number.isFinite(outboundAt);
  const outboundDateMismatch = hasOutboundTime && colomboDayKey(new Date(outboundAt)) !== group.departure_date;
  // A flight left on a later date after a departure edit cannot extend the
  // forecast window. An earlier recorded flight still shortens the window.
  const usesOutboundTime = hasOutboundTime && (!outboundDateMismatch || outboundAt < plannedStart);
  const departure = usesOutboundTime ? outboundAt : plannedStart;
  const blocked = open.filter((item) => item.status === "BLOCKED").length;
  const overdue = open.filter((item) => item.due_at && Date.parse(item.due_at) < now).length;
  const dueAfterCutoff = open.filter((item) => item.due_at && Date.parse(item.due_at) > departure).length;
  const unscheduled = open.filter((item) => !item.due_at).length;
  const atRisk = open.some((item) => item.status === "AT_RISK");

  return {
    asOf: new Date(now).toISOString(),
    minimumSize: {
      ...forecast({
        current,
        target: group.minimum_group_size,
        cutoff: Number.isFinite(decision) ? decision : null,
        observations: observe(
          confirmed.map((booking) => ({ at: booking.confirmed_at, units: booking.traveller_count })),
          group.created_at,
          now,
        ),
        now,
        ceiling: Math.max(current, group.capacity),
        salesPaused: group.sales_status !== "SELLING" && group.sales_status !== "LIMITED_AVAILABILITY",
      }),
      heldOrPending,
    },
    readiness: {
      ...forecast({
        current: complete.length,
        target: required.length,
        cutoff: Number.isFinite(departure) ? departure : null,
        observations: observe(
          complete.map((item) => ({ at: recordedCompletions.get(item.id), units: 1 })),
          group.created_at,
          now,
        ),
        now,
        ceiling: required.length,
        blocked: blocked > 0 || dueAfterCutoff > 0,
        incompleteSchedule: overdue > 0 || unscheduled > 0 || atRisk || !usesOutboundTime || outboundDateMismatch,
      }),
      usesOutboundTime,
      outboundDateMismatch,
      blocked,
      overdue,
      dueAfterCutoff,
      unscheduled,
    },
  };
}
