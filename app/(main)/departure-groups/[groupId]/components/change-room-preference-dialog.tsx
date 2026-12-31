"use client";

import { Button } from "@/components/ui/button";
import { useDepartureCapabilities } from "@/app/(main)/departure-groups/capabilities-context";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { toast } from "@/components/ui/toast";
import { type StaffRole } from "@/lib/access/departure-groups-access";
import { cn } from "@/lib/utils";
import { changeRoomPreferenceSchema } from "@/lib/validations/departure-groups";
import { useResetOnOpen } from "@/hooks/use-reset-on-open";
import { BedDouble, Loader2, TriangleAlert } from "lucide-react";
import React, { useContext, useMemo, useState, useTransition } from "react";
import { unstable_rethrow } from "next/navigation";

import { changeRoomPreferenceAction } from "../../actions";
import type {
  DepartureGroupBooking,
  DepartureGroupManifestRow,
  DepartureGroupPricing,
  RoomType,
} from "../../types";
import {
  ROOM_TYPE_LABELS,
  formatExactCurrency,
  formatLedgerAmount,
} from "../../utils";
import { TONE_TEXT } from "@/lib/ui/tone";
import { Card } from "@/components/ui/card";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
  InputGroupTextarea,
} from "@/components/ui/input-group";
import CommitConsequence from "./customisation/dialogs/commit-consequence";
import { embeddedFooterCls } from "./customisation/dialogs/common";
import {
  ImpactContext,
  ImpactPanel,
  ImpactRows,
  moneyChange,
} from "./customisation/dialogs/impact-rail";
import { UI_FEEDBACK, UI_GRID, UI_ICON, UI_PANEL, UI_ROW, UI_STACK, UI_TEXT } from "@/design-tokens";

interface ChangeRoomPreferenceDialogProps {
  booking: DepartureGroupBooking | null;
  /** Travellers on this booking (manifest rows filtered by booking id). */
  travellers: DepartureGroupManifestRow[];
  pricing: DepartureGroupPricing;
  role: StaffRole;
  open: boolean;
  onClose: () => void;
  /** Render only the fields + footer, without an own Dialog wrapper, for use inside a master dialog. */
  embedded?: boolean;
  /** A selection made elsewhere, carried into this form. */
  draft?: RoomChangeDraft;
  /** Offered when the decision needs more room than a row popover has. */
  onReviewFullImpact?: (draft: RoomChangeDraft) => void;
  /** True from the click on save until the result is back. */
  onBusyChange?: (busy: boolean) => void;
  onSaved?: (bookingId: string, message: string) => void;
}

export interface RoomChangeDraft {
  preference: RoomType;
  reprice: boolean;
  price: string;
  releaseRooms: boolean;
  note: string;
}

const TIERS: RoomType[] = ["QUAD", "TRIPLE", "DOUBLE", "SINGLE"];

/**
 * Changes a booking's room occupancy tier.
 *
 * The preference is a booking-level field, so this is deliberately framed as a
 * change for everyone on the booking rather than for the one pilgrim whose row
 * was clicked. Two consequences are surfaced before the operator commits:
 *
 *   * the money — a tier has its own current rate, so switching tiers offers a
 *     reprice and shows the resulting total and balance (finance roles only;
 *     only a pricing role may actually apply it), and
 *   * the rooming — assignments made for the old occupancy go stale, so they can
 *     be released in the same step and rebuilt in Hotels & Rooms.
 */
const ChangeRoomPreferenceDialog = ({
  booking,
  travellers,
  pricing,
  role,
  open,
  onClose,
  embedded = false,
  draft,
  onReviewFullImpact,
  onBusyChange,
  onSaved,
}: ChangeRoomPreferenceDialogProps) => {
  const can = useDepartureCapabilities(role);
  const sheet = useContext(ImpactContext);
  const hasImpactRail = sheet !== null;
  const [isPending, startTransition] = useTransition();

  const current = booking?.roomOccupancyPreference ?? "QUAD";
  const seed = (): RoomChangeDraft =>
    draft ?? {
      preference: current,
      reprice: false,
      price: String(booking?.packagePricePerPerson ?? 0),
      releaseRooms: true,
      note: "",
    };
  const [preference, setPreference] = useState<RoomType>(() => seed().preference);
  const [reprice, setReprice] = useState(() => seed().reprice);
  const [price, setPrice] = useState(() => seed().price);
  const [releaseRooms, setReleaseRooms] = useState(() => seed().releaseRooms);
  const [note, setNote] = useState(() => seed().note);
  const [error, setError] = useState<string | null>(null);

  // The dialog stays mounted between opens (so it can animate), so the form
  // has to re-sync from `booking` each time it opens rather than only on
  // first mount.
  useResetOnOpen(open, booking?.id ?? "", () => {
    const next = seed();
    setPreference(next.preference);
    setReprice(next.reprice);
    setPrice(next.price);
    setReleaseRooms(next.releaseRooms);
    setNote(next.note);
    setError(null);
  });

  const priceByTier = useMemo(
    () =>
      ({
        QUAD: pricing.quadPrice,
        TRIPLE: pricing.triplePrice,
        DOUBLE: pricing.doublePrice,
        SINGLE: pricing.singlePrice,
        OTHER: null,
      }) as Record<RoomType, number | null>,
    [pricing],
  );

  const currency = pricing.currency || "LKR";
  const assigned = travellers.filter((t) => t.roomId);
  const lockedCount = travellers.filter(
    (t) => t.roomAssignmentStatus === "LOCKED",
  ).length;
  const releasableCount = assigned.length - lockedCount;

  // A tier the group never priced (OTHER, or a tier missing from the current pricing)
  // stays selectable, it just cannot suggest a rate.
  const tiers = TIERS.includes(current) ? TIERS : [...TIERS, current];

  const parsedPrice = Math.max(0, Math.round(Number(price) || 0));
  const willReprice = reprice && can.overrideCapacityAndPrice;
  const effectivePrice = willReprice
    ? parsedPrice
    : (booking?.packagePricePerPerson ?? 0);
  const newTotal = effectivePrice * (booking?.travellerCount ?? 0);
  const newOutstanding = Math.max(newTotal - (booking?.amountPaid ?? 0), 0);
  const belowCollected = newTotal < (booking?.amountPaid ?? 0);

  const priceChanged =
    willReprice && parsedPrice !== (booking?.packagePricePerPerson ?? 0);
  const tierChanged = preference !== booking?.roomOccupancyPreference;
  const hasChange = tierChanged || priceChanged;

  // Without a reprice the booking keeps its own figures, even where the blended
  // per-person rate would not multiply back to them exactly.
  const currentTotal = booking?.totalBookingValue ?? 0;
  const currentOutstanding = booking?.outstandingBalance ?? 0;
  const shownTotal = willReprice ? newTotal : currentTotal;
  const shownOutstanding = willReprice ? newOutstanding : currentOutstanding;

  /** Picking a tier re-prices to that tier's current rate, as Add Booking does. */
  const chooseTier = (tier: RoomType) => {
    setPreference(tier);
    setError(null);

    if (tier === booking?.roomOccupancyPreference) {
      setPrice(String(booking?.packagePricePerPerson ?? 0));
      setReprice(false);
      return;
    }

    const tierPrice = priceByTier[tier];
    if (tierPrice !== null && tierPrice !== undefined) {
      setPrice(String(tierPrice));
      setReprice(tierPrice !== (booking?.packagePricePerPerson ?? 0));
    }
  };

  const submit = () => {
    setError(null);

    if (!booking) return;

    if (!hasChange) {
      setError("Pick a different occupancy tier, or change the rate.");
      return;
    }
    if (belowCollected) {
      setError(
        `That rate puts the booking total at ${formatExactCurrency(
          newTotal,
          currency,
        )}, below the ${formatExactCurrency(
          booking.amountPaid,
          currency,
        )} already collected. Raise a refund first.`,
      );
      return;
    }

    const payload = {
      bookingId: booking.id,
      departureGroupId: booking.departureGroupId,
      roomOccupancyPreference: preference,
      pricePerPerson: willReprice ? parsedPrice : undefined,
      releaseRoomAssignments: releaseRooms && releasableCount > 0,
      note: note.trim() || undefined,
    };

    const check = changeRoomPreferenceSchema.safeParse(payload);
    if (!check.success) {
      setError(check.error.issues[0]?.message ?? "That change is not valid.");
      return;
    }

    onBusyChange?.(true);
    startTransition(async () => {
      let result: Awaited<ReturnType<typeof changeRoomPreferenceAction>>;
      try {
        result = await changeRoomPreferenceAction(check.data);
      } catch (thrown) {
        unstable_rethrow(thrown);
        onBusyChange?.(false);
        setError(
          "The change could not be sent. Check your connection and the booking, then try again.",
        );
        return;
      }
      onBusyChange?.(false);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      const savedMessage = `Room preference saved for ${result.travellerCount} traveller${result.travellerCount === 1 ? "" : "s"}`;

      const parts = [
        `${result.bookingReference}: ${
          ROOM_TYPE_LABELS[result.previousPreference]
        } → ${ROOM_TYPE_LABELS[result.roomOccupancyPreference]} for ${
          result.travellerCount
        } traveller${result.travellerCount === 1 ? "" : "s"}.`,
      ];
      if (result.repriced && can.viewFinance) {
        parts.push(
          `Total ${formatExactCurrency(
            result.totalBookingValue,
            currency,
          )}, outstanding ${formatExactCurrency(
            result.outstandingBalance,
            currency,
          )}.`,
        );
      }
      if (result.releasedRoomAssignments > 0) {
        parts.push(
          `${result.releasedRoomAssignments} room assignment${
            result.releasedRoomAssignments === 1 ? "" : "s"
          } released — rebuild rooming in Hotels & Rooms.`,
        );
      }
      if (result.lockedRoomAssignments > 0) {
        parts.push(
          `${result.lockedRoomAssignments} locked assignment${
            result.lockedRoomAssignments === 1 ? "" : "s"
          } kept.`,
        );
      }

      toast.add({
        title: savedMessage,
        description: parts.join(" "),
      });
      onSaved?.(booking.id, savedMessage);
      onClose();
    });
  };

  const body = (
    <>
      <div
        // Still on screen while saving, but not editable.
        inert={isPending}
        aria-busy={isPending}
        className={`${UI_STACK.card} flex-1 min-h-0 overflow-y-auto custom-scroll pb-4 *:shrink-0 *:grow-0`}
      >
        <ImpactPanel
          charge={shownTotal - currentTotal}
          nextOccupancy={preference}
          nextTotal={shownTotal}
          nextOutstanding={shownOutstanding}
          noteLabel="Activity note"
          note={note.trim()}
        />
        {/* The row popover states the scope in its own heading. */}
        {(!embedded || hasImpactRail) && (
          <p className={UI_TEXT.meta}>
            Occupancy is set on the booking, so this applies to everyone on it —
            not just the pilgrim you opened this from. Currently{" "}
            <strong className="text-foreground">
              {booking && ROOM_TYPE_LABELS[booking.roomOccupancyPreference]}
            </strong>
            .
          </p>
        )}

        <div className={UI_GRID.form}>
          {tiers.map((tier) => {
            const tierPrice = priceByTier[tier];
            const isCurrent = tier === booking?.roomOccupancyPreference;
            const isSelected = tier === preference;
            return (
              <Card
                key={tier}
                onClick={() => chooseTier(tier)}
                role="button"
                tabIndex={0}
                onKeyDown={(event) => {
                  if (event.key !== "Enter" && event.key !== " ") return;
                  event.preventDefault();
                  chooseTier(tier);
                }}
                aria-pressed={isSelected}
                className={cn(
                  "flex items-start justify-between gap-2 shadow-sm flex-row  rounded-sm px-3 py-2.5 text-left transition-colors",
                  isSelected
                    ? "border-primary/10 bg-primary/10!"
                    : " hover:bg-muted/50",
                )}
              >
                <div className="min-w-0">
                  <p
                    className={cn(
                      UI_TEXT.bodyStrong,
                      isSelected && "text-primary",
                    )}
                  >
                    {ROOM_TYPE_LABELS[tier]}
                  </p>
                  {can.viewFinance && (
                    <p className={`${UI_TEXT.caption} tabular-nums`}>
                      {tierPrice !== null && tierPrice !== undefined
                        ? `${formatExactCurrency(tierPrice, currency)} / person`
                        : "No price set"}
                    </p>
                  )}
                </div>
                {isCurrent && (
                  <span className={`${UI_TEXT.micro} shrink-0`}>
                    Current
                  </span>
                )}
              </Card>
            );
          })}
        </div>

        {can.viewFinance && (
          <div className={UI_STACK.md}>
            {can.overrideCapacityAndPrice ? (
              <label className="flex items-start gap-2.5 cursor-pointer">
                <Checkbox
                  checked={reprice}
                  onCheckedChange={(checked) => {
                    setReprice(checked === true);
                    setError(null);
                  }}
                  className="mt-0.5"
                />
                <span>
                  <span className={UI_TEXT.body}>
                    Reprice this booking at the new rate
                  </span>
                  <span className={`${UI_TEXT.caption} block`}>
                    Updates the total, the outstanding balance and every
                    traveller&apos;s payment status.
                  </span>
                </span>
              </label>
            ) : (
              <p className={UI_TEXT.caption}>
                Your role cannot change the package price — the booking keeps
                its current rate and finance can reprice it.
              </p>
            )}

            {willReprice && (
              <div className={UI_STACK.field}>
                <span className={UI_TEXT.label}></span>
                <InputGroup>
                  <InputGroupAddon align={"block-start"}>
                    <InputGroupText> Package price / person</InputGroupText>
                  </InputGroupAddon>
                  <InputGroupInput
                    type="number"
                    inputMode="numeric"
                    min={0}
                    value={price}
                    onChange={(e) => {
                      setPrice(e.target.value);
                      setError(null);
                    }}
                    className="tabular-nums"
                  />
                </InputGroup>
              </div>
            )}

            {/* In the sheet, the impact rail carries these figures from `xl`. */}
            <ImpactRows
              className={cn(
                "border-y border-border/60",
                hasImpactRail && "xl:hidden",
              )}
              rows={[
                {
                  label: "Total booking value",
                  value: moneyChange(currentTotal, shownTotal, currency),
                },
                {
                  label: "Amount paid",
                  value: (
                    <span className={TONE_TEXT.success}>
                      {formatLedgerAmount(booking?.amountPaid ?? 0, currency)}
                    </span>
                  ),
                },
                {
                  label: "Outstanding balance",
                  value: (
                    <span
                      className={cn(
                        shownOutstanding > 0 && "text-destructive",
                      )}
                    >
                      {moneyChange(
                        currentOutstanding,
                        shownOutstanding,
                        currency,
                      )}
                    </span>
                  ),
                },
              ]}
            />
          </div>
        )}

        {assigned.length > 0 && (
          <div className={`${UI_PANEL.summary} ${UI_STACK.sm}`}>
            <p className={`${UI_ROW.default} ${UI_TEXT.number}`}>
              <BedDouble className={`${UI_ICON.smMuted} shrink-0`} />
              {assigned.length} of {booking?.travellerCount} traveller
              {booking?.travellerCount === 1 ? " is" : "s are"} already in a
              room.
            </p>
            {releasableCount > 0 ? (
              <label className="flex items-start gap-2.5 cursor-pointer">
                <Checkbox
                  checked={releaseRooms}
                  onCheckedChange={(checked) =>
                    setReleaseRooms(checked === true)
                  }
                  className="mt-0.5"
                />
                <span>
                  <span className={UI_TEXT.body}>
                    Release {releasableCount} room assignment
                    {releasableCount === 1 ? "" : "s"}
                  </span>
                  <span className={`${UI_TEXT.caption} block`}>
                    Rooms booked for the old occupancy no longer fit. Rebuild
                    rooming in Hotels &amp; Rooms afterwards.
                  </span>
                </span>
              </label>
            ) : (
              <p className={UI_TEXT.caption}>
                Every assignment is locked, so rooming is left untouched.
              </p>
            )}
            {lockedCount > 0 && releasableCount > 0 && (
              <p className={UI_TEXT.caption}>
                {lockedCount} locked assignment
                {lockedCount === 1 ? " is" : "s are"} kept regardless.
              </p>
            )}
          </div>
        )}

        <InputGroup>
          <InputGroupAddon align={"block-start"}>
            <InputGroupText> Reason (optional)</InputGroupText>
          </InputGroupAddon>
          <InputGroupTextarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Why the occupancy changed — goes on the activity trail…"
            rows={2}
          />
        </InputGroup>
      </div>

      {booking && (
        <CommitConsequence
          className="shrink-0 py-2"
          who={`${booking.travellerCount === 1 ? "1 traveller" : `All ${booking.travellerCount} travellers`} on ${booking.bookingReference}`}
          what={[
            tierChanged
              ? `${ROOM_TYPE_LABELS[booking.roomOccupancyPreference]} → ${ROOM_TYPE_LABELS[preference]}`
              : `Current: ${ROOM_TYPE_LABELS[booking.roomOccupancyPreference]}`,
            hasChange && !tierChanged ? "new rate" : "",
            releaseRooms && releasableCount > 0
              ? `releases ${releasableCount} room assignment${releasableCount === 1 ? "" : "s"}`
              : "",
          ]
            .filter(Boolean)
            .join(", ")}
          money={
            shownTotal === currentTotal ? (
              "Booking price stays the same."
            ) : can.viewFinance ? (
              <>
                Total {formatExactCurrency(currentTotal, currency)} →{" "}
                {formatExactCurrency(shownTotal, currency)}
                <span className="block">
                  Balance {formatExactCurrency(currentOutstanding, currency)} →{" "}
                  {formatExactCurrency(shownOutstanding, currency)}
                </span>
              </>
            ) : (
              "The booking price changes."
            )
          }
        />
      )}

      {/* A price or rooming effect is worth more space than the popover has. */}
      {onReviewFullImpact &&
        hasChange &&
        (willReprice || assigned.length > 0) && (
          <Button
            variant="link"
            size="sm"
            className="shrink-0 self-start px-0"
            disabled={isPending}
            onClick={() =>
              onReviewFullImpact({
                preference,
                reprice,
                price,
                releaseRooms,
                note,
              })
            }
          >
            Review full impact
          </Button>
        )}

      {error && (
        <div role="alert" className={cn(UI_FEEDBACK.errorBanner, "shrink-0")}>
          <TriangleAlert className={UI_ICON.lead} />
          <span>{error}</span>
        </div>
      )}

      <DialogFooter
        className={cn(
          "shrink-0",
          embedded && embeddedFooterCls,
        )}
      >
        <Button
          variant="ghost"
          onClick={sheet?.cancel ?? onClose}
          disabled={isPending}
          className="w-full sm:w-auto"
        >
          Cancel
        </Button>
        <Button
          disabled={isPending || !booking || !hasChange || belowCollected}
          onClick={submit}
          className="w-full sm:w-auto"
        >
          {isPending && <Loader2 className="animate-spin" />}
          Save room preference
        </Button>
      </DialogFooter>
    </>
  );

  if (embedded) return body;

  return (
    <Dialog open={open} busy={isPending} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="sm:max-w-3xl [--dialog-pad:0px]">
        <DialogHeader className="px-5 pt-5">
          <DialogTitle>Change Room Preference</DialogTitle>
          <DialogDescription>
            {booking?.bookingReference} · {booking?.primaryContactName} ·{" "}
            {booking?.travellerCount} traveller
            {booking?.travellerCount === 1 ? "" : "s"}
          </DialogDescription>
        </DialogHeader>
        <div className="px-5 pb-5">{body}</div>
      </DialogContent>
    </Dialog>
  );
};

export default ChangeRoomPreferenceDialog;
