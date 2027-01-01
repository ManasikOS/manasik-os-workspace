import Link from "next/link";

import { EmptyState, ToneBadge } from "@/components/ui/tone-badge";
import { UI_STACK, UI_TEXT } from "@/design-tokens";
import type { SeatPacePoint } from "@/lib/data/dashboard/dashboard-pace";
import { TONE_BAR } from "@/lib/ui/tone";
import { cn } from "@/lib/utils";

import DashboardCard from "./dashboard-card";

/** Seats still to sell, by departure. The target is a straight-line planning figure, not a forecast. */
export default function SeatList({ points }: { points: SeatPacePoint[] }) {
  return (
    <DashboardCard title="Seats to sell" description="Booked vs planning target, soonest first" href="/departure-groups">
      {points.length === 0 ? (
        <EmptyState title="No groups on sale" description="Upcoming departures appear here." />
      ) : (
        <ul className={UI_STACK.card}>
          {points.slice(0, 5).map((point) => (
            <li key={point.groupId} className={UI_STACK.xs}>
              <div className="flex items-center justify-between gap-2">
                <Link href={point.destination} className={cn(UI_TEXT.label, "truncate hover:underline")}>
                  {point.groupName}
                </Link>
                <ToneBadge tone={point.paceTone} label={point.paceTone === "success" ? "On target" : "Below target"} />
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                <div className={cn("h-full rounded-full", TONE_BAR.brand)} style={{ width: `${Math.min(100, point.fillPercent)}%` }} />
              </div>
              <p className={UI_TEXT.meta}>
                {point.fillPercent}% booked · target {point.expectedFillPercent}% · departs in {point.daysUntilDeparture} days
              </p>
            </li>
          ))}
        </ul>
      )}
    </DashboardCard>
  );
}
