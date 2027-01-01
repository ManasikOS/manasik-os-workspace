"use client";

import { useTranslations } from "next-intl";
import { useDataLabel } from "@/lib/i18n/use-data-label";
import { Loader2 } from "lucide-react";
import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import { ToneBadge } from "@/components/ui/tone-badge";
import { useResetOnOpen } from "@/hooks/use-reset-on-open";
import { cn } from "@/lib/utils";
import { UI_DIALOG, UI_STACK, UI_TEXT } from "@/design-tokens";

import { promoteWaitlistAction } from "../../actions";
import type { DepartureGroupBooking } from "../../types";

/** Queue order as the promotion itself applies it. */
export function waitlistQueue(bookings: DepartureGroupBooking[]): DepartureGroupBooking[] {
  return bookings
    .filter((booking) => booking.bookingStatus === "WAITLIST")
    .sort(
      (a, b) =>
        (a.waitlistPosition ?? Number.MAX_SAFE_INTEGER) - (b.waitlistPosition ?? Number.MAX_SAFE_INTEGER) ||
        a.createdAt.localeCompare(b.createdAt),
    );
}

const travellers = (count: number) => `${count} traveller${count === 1 ? "" : "s"}`;

export default function WaitlistPromotionDialog({
  groupId,
  bookings,
  availableSeats,
  open,
  onClose,
}: {
  groupId: string;
  bookings: DepartureGroupBooking[];
  availableSeats: number;
  open: boolean;
  onClose: () => void;
}) {
  const td = useTranslations("detail");
  const say = useDataLabel();
  const [isPending, startTransition] = useTransition();
  const [chosenId, setChosenId] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);

  useResetOnOpen(open, groupId, () => {
    setChosenId(null);
    setReason("");
    setError(null);
  });

  const queue = waitlistQueue(bookings);
  const first = queue[0];
  const firstFits = !!first && first.travellerCount <= availableSeats;
  // The queue may only be passed over when the party at its head cannot be seated.
  const eligible = firstFits ? [first] : queue.filter((booking) => booking.travellerCount <= availableSeats);
  const chosen = eligible.find((booking) => booking.id === chosenId) ?? (firstFits ? first : null);
  const bypassing = !!chosen && chosen.id !== first?.id;

  const promote = () => {
    if (!chosen) return;
    setError(null);
    startTransition(async () => {
      const result = await promoteWaitlistAction({
        departureGroupId: groupId,
        bookingId: chosen.id,
        bypassReason: bypassing ? reason.trim() : undefined,
      });
      if (!result.ok) return setError(result.error);
      toast.add({
        title: say("Promoted from waitlist"),
        description: td("nowHolds", { reference: result.bookingReference, name: result.primaryContactName, count: result.travellerCount }),
      });
      onClose();
    });
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !next && !isPending && onClose()}>
      <DialogContent className={UI_DIALOG.scrolling}>
        <DialogHeader>
          <DialogTitle>{say("Promote from waitlist")}</DialogTitle>
          <DialogDescription>
            {availableSeats}{" "}{say("seat")}{availableSeats === 1 ? "" : "s"}{" "}{say("available. A promoted booking gets a seat hold, not a confirmation.")}
          </DialogDescription>
        </DialogHeader>

        <div className={cn(UI_STACK.card, "overflow-y-auto")}>
          {!firstFits && first && (
            <p className={UI_TEXT.meta}>
              {eligible.length > 0
                ? td("cannotFit", { needed: travellers(first.travellerCount) })
                : say("No waitlisted party fits the available seats.")}
            </p>
          )}
          <ol className={UI_STACK.sm}>
            {queue.map((booking, index) => {
              const selectable = eligible.includes(booking);
              return (
                <li key={booking.id}>
                  <label
                    className={cn(
                      "flex items-center gap-3 rounded-md border p-3",
                      selectable ? "cursor-pointer has-[:checked]:border-primary" : "opacity-60",
                    )}
                  >
                    <input
                      type="radio"
                      name="waitlist-booking"
                      checked={chosen?.id === booking.id}
                      disabled={!selectable || isPending}
                      onChange={() => setChosenId(booking.id)}
                    />
                    <span className="min-w-0 flex-1">
                      <span className={cn(UI_TEXT.bodyStrong, "block truncate")}>
                        {index + 1}. {booking.primaryContactName}
                      </span>
                      <span className={UI_TEXT.meta}>
                        {booking.bookingReference} · {travellers(booking.travellerCount)}
                      </span>
                    </span>
                    {booking.travellerCount > availableSeats && <ToneBadge tone="warning" label={say("Does not fit")} />}
                  </label>
                </li>
              );
            })}
          </ol>

          {bypassing && (
            <div className={UI_STACK.field}>
              <label htmlFor="waitlist-bypass-reason" className={UI_TEXT.label}>
                {say("Why is the queue being bypassed?")}
              </label>
              <Textarea
                id="waitlist-bypass-reason"
                value={reason}
                maxLength={500}
                rows={2}
                disabled={isPending}
                onChange={(event) => setReason(event.target.value)}
              />
            </div>
          )}
          {error && <p role="alert" className={UI_TEXT.error}>{error}</p>}
        </div>

        <DialogFooter>
          <Button variant="ghost" onClick={onClose} disabled={isPending}>
            {say("Cancel")}
          </Button>
          <Button onClick={promote} disabled={isPending || !chosen || (bypassing && !reason.trim())}>
            {isPending && <Loader2 className="animate-spin" />}
            {say("Promote booking")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
