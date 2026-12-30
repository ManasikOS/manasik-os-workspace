"use client";

import Link from "next/link";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/tone-badge";
import type { Tone } from "@/lib/ui/tone";

import { useOperations } from "../../operations-store";
import { formatDate, formatDateTime } from "../../utils";
import StatusDot from "../status-dot";
import { UI_ROW, UI_TEXT } from "@/design-tokens";

const CHECKIN: Record<string, { label: string; tone: Tone }> = {
  ALL_CLEAR: { label: "All clear", tone: "success" },
  DELAY: { label: "Delay", tone: "warning" },
  ISSUE: { label: "Issue", tone: "danger" },
  EMERGENCY: { label: "Emergency", tone: "danger" },
};

const ITINERARY: Record<string, { label: string; tone: Tone }> = {
  PUBLISHED: { label: "Itinerary published", tone: "success" },
  DRAFT: { label: "Itinerary still draft", tone: "warning" },
  MISSING: { label: "No itinerary", tone: "danger" },
};

/** Groups that are travelling now: guide acknowledgements, handovers, check-ins and itinerary. */
export default function InTripTab() {
  const { inTrip } = useOperations();

  if (!inTrip) return <EmptyState title="Trips are unavailable" description="Refresh to try again." />;
  if (inTrip.length === 0) return <EmptyState title="No trips under way" />;

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {inTrip.map((trip) => {
        const checkin = trip.latestCheckin ? CHECKIN[trip.latestCheckin.status] : null;
        return (
          <Card key={trip.groupId} className="gap-3">
            <div className={`${UI_ROW.actions} justify-between`}>
              <div>
                <p className={UI_TEXT.emphasis}>{trip.groupName}</p>
                <p className={UI_TEXT.caption}>Returns {formatDate(trip.returnDate)}</p>
              </div>
              <StatusDot tone={ITINERARY[trip.itineraryStatus].tone} label={ITINERARY[trip.itineraryStatus].label} />
            </div>

            <div className="text-xs">
              <p className="font-medium text-foreground">Latest check-in</p>
              {trip.latestCheckin && checkin ? (
                <p className={`${UI_ROW.actions} text-muted-foreground`}>
                  <StatusDot tone={checkin.tone} label={checkin.label} />
                  {trip.latestCheckin.staffName} · {formatDateTime(trip.latestCheckin.createdAt)}
                  {trip.latestCheckin.note && ` · ${trip.latestCheckin.note}`}
                </p>
              ) : (
                <p className="text-muted-foreground">No check-in yet.</p>
              )}
            </div>

            <div className="text-xs">
              <p className="font-medium text-foreground">Guide briefings</p>
              {trip.briefings.total === 0 ? (
                <p className="text-muted-foreground">No briefing has been sent.</p>
              ) : trip.briefings.unacknowledged.length === 0 ? (
                <p className="text-muted-foreground">All {trip.briefings.total} acknowledged.</p>
              ) : (
                trip.briefings.unacknowledged.map((b, index) => (
                  <Link key={`${b.staffId}-${index}`} href={`/guides-field-team/${b.staffId}`} className="block text-muted-foreground hover:underline">
                    {b.staffName} has not acknowledged “{b.title}”
                  </Link>
                ))
              )}
            </div>

            {trip.pendingHandovers.length > 0 && (
              <div className="text-xs">
                <p className="font-medium text-foreground">Pending handovers</p>
                {trip.pendingHandovers.map((h, index) => (
                  <Link key={`${h.staffId}-${index}`} href={`/guides-field-team/${h.staffId}`} className="block text-muted-foreground hover:underline">
                    Waiting for {h.staffName} since {formatDateTime(h.createdAt)}
                  </Link>
                ))}
              </div>
            )}

            <Button variant="outline_without_border" size="sm" className="self-start" render={<Link href={`/itinerary-services/${trip.groupId}`} />}>
              Attendance &amp; vouchers
            </Button>
          </Card>
        );
      })}
    </div>
  );
}
