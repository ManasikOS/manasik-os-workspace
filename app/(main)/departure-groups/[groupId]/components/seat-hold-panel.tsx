import { Card } from "@/components/ui/card";
import { UI_STACK, UI_TEXT } from "@/design-tokens";
import { TONE_TEXT } from "@/lib/ui/tone";

import type { DepartureGroupBooking, SeatHoldSweepStatus } from "../../types";
import { formatDateTime } from "../../utils";

/** What the hourly seat-hold sweep has done for this group, and what it has not. */
export default function SeatHoldPanel({
  bookings,
  sweep,
  now,
}: {
  bookings: DepartureGroupBooking[];
  sweep: SeatHoldSweepStatus;
  now: number;
}) {
  const released = bookings.filter((booking) => booking.holdReleasedAt);
  const overdue = bookings.filter(
    (booking) =>
      booking.bookingStatus === "HELD" && !!booking.seatHoldExpiresAt && Date.parse(booking.seatHoldExpiresAt) < now,
  );
  const releasedSeats = released.reduce((sum, booking) => sum + booking.travellerCount, 0);
  if (!released.length && !overdue.length && !bookings.some((booking) => booking.bookingStatus === "HELD")) return null;

  return (
    <Card className="gap-3">
      <h3 className={UI_TEXT.emphasis}>Seat holds</h3>
      <dl className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div>
          <dt className={UI_TEXT.caption}>Last successful sweep</dt>
          <dd className={UI_TEXT.bodyStrong}>
            {sweep.lastSuccessAt ? formatDateTime(sweep.lastSuccessAt) : "None recorded"}
          </dd>
        </div>
        <div>
          <dt className={UI_TEXT.caption}>Released after expiry</dt>
          <dd className={UI_TEXT.bodyStrong}>
            {released.length} booking{released.length === 1 ? "" : "s"} · {releasedSeats} seat{releasedSeats === 1 ? "" : "s"}
          </dd>
        </div>
        <div>
          <dt className={UI_TEXT.caption}>Overdue, not yet released</dt>
          <dd className={`${UI_TEXT.bodyStrong} ${overdue.length ? TONE_TEXT.warning : ""}`}>{overdue.length}</dd>
        </div>
      </dl>
      {overdue.length > 0 && (
        <ul className={UI_STACK.xs}>
          {overdue.map((booking) => (
            <li key={booking.id} className={UI_TEXT.meta}>
              {booking.bookingReference} · {booking.primaryContactName} · {booking.travellerCount} seat
              {booking.travellerCount === 1 ? "" : "s"} · expired {formatDateTime(booking.seatHoldExpiresAt!)}
              {booking.amountPaid > 0 && " · money received, so staff must decide"}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
