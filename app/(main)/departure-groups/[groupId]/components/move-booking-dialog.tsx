"use client";

import { useLocale } from "next-intl";
import { useTranslations } from "next-intl";
import { useDataLabel } from "@/lib/i18n/use-data-label";
import { useResetOnOpen } from "@/hooks/use-reset-on-open";
import { useDepartureCapabilities } from "@/app/(main)/departure-groups/capabilities-context";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
  InputGroupTextarea,
} from "@/components/ui/input-group";
import { toast } from "@/components/ui/toast";
import { type StaffRole } from "@/lib/access/departure-groups-access";
import { cn } from "@/lib/utils";
import { moveBookingSchema } from "@/lib/validations/departure-groups";
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  Check,
  Loader2,
  Search,
  TriangleAlert,
} from "lucide-react";
import React, { useMemo, useState, useTransition } from "react";

import { moveBookingToGroupAction } from "../../actions";
import { SalesStatusBadge } from "../../components/status-badges";
import type {
  DepartureGroupBooking,
  DepartureGroupManifestRow,
  MoveTargetGroupOption,
} from "../../types";
import { ROOM_TYPE_LABELS, formatDate, formatExactCurrency } from "../../utils";
import { Card } from "@/components/ui/card";
import { CurrencyInput } from "@/components/ui/currency-input";
import SearchInput from "@/components/ui/search-input";
import { TONE_CLASS, TONE_TEXT } from "@/lib/ui/tone";
import { UI_DIALOG, UI_FEEDBACK, UI_ICON, UI_PANEL, UI_ROW, UI_STACK, UI_TEXT } from "@/design-tokens";

interface MoveBookingDialogProps {
  booking: DepartureGroupBooking | null;
  /** Travellers on this booking (manifest rows filtered by booking id). */
  travellers: DepartureGroupManifestRow[];
  /** Groups still open for travel, excluding the one being viewed. */
  targets: MoveTargetGroupOption[];
  role: StaffRole;
  open: boolean;
  onClose: () => void;
  /** Called only after something was saved, so callers can reload just then. */
  onSaved?: () => void;
}

/**
 * Moves a booking and everyone on it into another departure group.
 *
 * The move is destructive in ways that are not obvious from the row action, so
 * the dialog states them before the operator commits: rooming is released, every
 * traveller drops back to PENDING on flights, the document requirement count
 * rebases onto the target group's snapshot, and the payment due date follows the
 * new departure date. Seat fit is checked against the target up front — a group
 * without room for the whole booking cannot be picked at all.
 */
const MoveBookingDialog = ({
  booking,
  travellers,
  targets,
  role,
  open,
  onClose,
  onSaved,
}: MoveBookingDialogProps) => {
  const locale = useLocale();
  const td = useTranslations("detail");
  const say = useDataLabel();
  const can = useDepartureCapabilities(role);
  const [isPending, startTransition] = useTransition();

  const [step, setStep] = useState<1 | 2>(1);
  const [search, setSearch] = useState("");
  const [targetId, setTargetId] = useState<string | null>(null);
  const [reprice, setReprice] = useState(true);
  const [priceOverride, setPriceOverride] = useState<string | null>(null);
  const [reissueReference, setReissueReference] = useState(false);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);

  // The dialog stays mounted between opens (so it can animate), so the
  // wizard has to reset each time it opens rather than only on first mount.
  useResetOnOpen(open, booking?.id ?? "", () => {
    setStep(1);
    setSearch("");
    setTargetId(null);
    setReprice(true);
    setPriceOverride(null);
    setReissueReference(false);
    setNote("");
    setError(null);
  });

  const rows = useMemo(() => {
    const needle = search.trim().toLowerCase();
    if (!needle) return targets;
    return targets.filter((target) =>
      [target.groupName, target.groupCode, target.packageName, target.branch]
        .join(" ")
        .toLowerCase()
        .includes(needle),
    );
  }, [search, targets]);

  const target = targets.find((option) => option.id === targetId) ?? null;
  const needsSeats =
    booking?.bookingStatus !== "WAITLIST" &&
    booking?.bookingStatus !== "CANCELLED";

  const assignedRooms = travellers.filter((t) => t.roomId).length;
  const currency = target?.currency || "LKR";

  // The rate the booking's own occupancy tier carries in the target group.
  const tierPrice =
    target && booking
      ? target.priceByRoomType[booking.roomOccupancyPreference]
      : null;
  const canReprice = can.overrideCapacityAndPrice && can.viewFinance;
  const rateAvailable = tierPrice !== null;
  const rate = tierPrice ?? booking?.packagePricePerPerson ?? 0;
  const willReprice = canReprice && reprice && rateAvailable;

  const parsedOverride =
    priceOverride === null
      ? null
      : Math.max(0, Math.round(Number(priceOverride) || 0));
  const newPrice = willReprice
    ? (parsedOverride ?? rate)
    : (booking?.packagePricePerPerson ?? 0);
  // An unchanged rate leaves the total alone: discounts, add-ons and child fares are already in it.
  const newTotal =
    newPrice === booking?.packagePricePerPerson
      ? booking.totalBookingValue
      : newPrice * (booking?.travellerCount ?? 0);
  const newOutstanding = Math.max(newTotal - (booking?.amountPaid ?? 0), 0);
  const belowCollected = newTotal < (booking?.amountPaid ?? 0);

  const submit = () => {
    setError(null);

    if (!booking) return;

    if (!target) {
      setError(say("Pick the group to move this booking into."));
      return;
    }
    if (needsSeats && target.availableSeats < booking.travellerCount) {
      setError(
        td("onlyLeft", { group: target.groupName, count: target.availableSeats, needed: booking.travellerCount }),
      );
      return;
    }
    if (belowCollected) {
      setError(
        td("belowCollected", { total: formatExactCurrency(newTotal, currency), paid: formatExactCurrency(booking.amountPaid, currency) }),
      );
      return;
    }

    const payload = {
      bookingId: booking.id,
      fromGroupId: booking.departureGroupId,
      toGroupId: target.id,
      pricePerPerson:
        willReprice && newPrice !== booking.packagePricePerPerson
          ? newPrice
          : undefined,
      reissueReference,
      note: note.trim() || undefined,
    };

    const check = moveBookingSchema.safeParse(payload);
    if (!check.success) {
      setError(check.error.issues[0]?.message ?? say("That move is not valid."));
      return;
    }

    startTransition(async () => {
      const result = await moveBookingToGroupAction(payload);
      if (!result.ok) {
        setError(result.error);
        return;
      }

      const parts = [
        td("movedTo", { reference: result.previousReference === result.bookingReference ? result.bookingReference : `${result.previousReference} → ${result.bookingReference}`, group: result.toGroupName, code: result.toGroupCode, count: result.travellerCount }),
      ];
      if (result.releasedRoomAssignments > 0) {
        parts.push(
          td("assignmentsReleased", { count: result.releasedRoomAssignments }),
        );
      }
      if (result.repriced && can.viewFinance) {
        parts.push(
          td("totalOutstanding", { total: formatExactCurrency(result.totalBookingValue, currency), outstanding: formatExactCurrency(result.outstandingBalance, currency) }),
        );
      }

      toast.add({
        title: say("Booking moved"),
        description: parts.join(" "),
      });
      onClose();
      onSaved?.();
    });
  };

  return (
    <Dialog open={open} busy={isPending} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="flex! h-[calc(100vh-5rem)] flex-col! gap-4 overflow-hidden sm:max-w-2xl!">
        <DialogHeader>
          <DialogTitle>{say("Move to Another Group")}</DialogTitle>
          <DialogDescription>
            {booking?.bookingReference} · {booking?.primaryContactName} ·{" "}
            {booking?.travellerCount}{" "}{say("traveller")}
            {booking?.travellerCount === 1 ? "" : "s"} ·{" "}
            {booking && ROOM_TYPE_LABELS[booking.roomOccupancyPreference]}{" "}
            {say("occupancy")}
          </DialogDescription>
          <div className={`${UI_ROW.default} mt-2`}>
            <StepChip
              index={1}
              label={say("Select Group")}
              active={step === 1}
              done={step === 2}
              onClick={() => {
                setStep(1);
                setError(null);
              }}
            />
            <div className="h-px flex-1 bg-border" />
            <StepChip
              index={2}
              label={say("Configure Move")}
              active={step === 2}
              done={false}
            />
          </div>
        </DialogHeader>

        {booking && (
          <div className={`${UI_STACK.card} ${UI_DIALOG.scrollBody}`}>
            {step === 1 && (
              <>
                {targets.length === 0 ? (
                  <p className={UI_TEXT.bodyMuted}>
                    {say("There is no other group open for travel to move this booking into.")}
                  </p>
                ) : (
                  <>
                    <div>
                      <SearchInput
                        value={search}
                        onChange={(value) => {
                          setSearch(value);
                        }}
                        placeholder={say("Search group, code, package, branch...")}
                      />
                    </div>

                    <div className={UI_STACK.sm}>
                      {rows.length === 0 && (
                        <p className={UI_TEXT.meta}>
                          {say("No group matches that search.")}
                        </p>
                      )}
                      {rows.map((option) => {
                        const short =
                          option.availableSeats < booking.travellerCount;
                        const blocked = needsSeats && short;
                        const isSelected = option.id === targetId;
                        return (
                          <Card
                            key={option.id}
                            aria-pressed={isSelected}
                            onClick={() => {
                              if (!blocked) {
                                setTargetId(option.id);
                                setPriceOverride(null);
                                setReprice(true);
                                setError(null);
                                setStep(2);
                              }
                            }}
                            className={cn(
                              "flex min-h-fit cursor-pointer flex-row items-start justify-between gap-3 rounded-sm px-4 py-3 text-left transition-colors",
                              isSelected
                                ? "bg-primary/5"
                                : "hover:bg-muted/50",
                              blocked && "opacity-60 cursor-not-allowed",
                            )}
                          >
                            <div className="min-w-0">
                              <div className={UI_ROW.actions}>
                                <p className={`${UI_TEXT.bodyStrong} truncate`}>
                                  {option.groupName}
                                </p>
                                <span className={`${UI_TEXT.micro} tabular-nums`}>
                                  {option.groupCode}
                                </span>
                                <SalesStatusBadge value={option.salesStatus} />
                              </div>
                              <p className={`${UI_ROW.icon} ${UI_TEXT.caption} mt-2`}>
                                <CalendarDays className={UI_ICON.xs} />
                                {formatDate(option.departureDate, locale)} –{" "}
                                {formatDate(option.returnDate, locale)} ·{" "}
                                {option.packageName}
                              </p>
                            </div>
                            <div className="text-right shrink-0">
                              <p
                                className={cn(
                                  "text-xs tabular-nums",
                                  blocked
                                    ? "text-destructive"
                                    : "text-foreground",
                                )}
                              >
                                {option.availableSeats} / {option.capacity}{" "}{say("free")}
                              </p>
                              {blocked && (
                                <p className={`${UI_TEXT.micro} text-destructive`}>
                                  {say("Needs")}{" "}{booking.travellerCount}
                                </p>
                              )}
                            </div>
                          </Card>
                        );
                      })}
                    </div>
                  </>
                )}
              </>
            )}

            {step === 2 && target && (
              <div className={`${UI_STACK.card} px-1`}>
                <div className={`${UI_PANEL.summary} ${UI_ROW.default} text-xs`}>
                  <span className="tabular-nums text-muted-foreground">
                    {booking.bookingReference}
                  </span>
                  <ArrowRight className={`${UI_ICON.smMuted} shrink-0`} />
                  <span className="text-foreground">
                    {target.groupName}{" "}
                    <span className="tabular-nums text-muted-foreground">
                      ({target.groupCode})
                    </span>
                  </span>
                  {needsSeats && (
                    <span className="ml-auto tabular-nums text-muted-foreground shrink-0">
                      {target.availableSeats} →{" "}
                      {target.availableSeats - booking.travellerCount}{" "}{say("seats free")}
                    </span>
                  )}
                </div>

                {/* What the move rewrites, said plainly. */}
                <ul className={`${UI_STACK.xs} ${UI_TEXT.meta}`}>
                  {assignedRooms > 0 && (
                    <li>
                      {assignedRooms}{" "}{say("room assignment")}
                      {assignedRooms === 1 ? "" : "s"}{" "}{say("will be released — those rooms belong to this group's hotels. Rebuild rooming in")}{" "}{target.groupName}.
                    </li>
                  )}
                  <li>
                    {say("Every traveller returns to")}{" "}<strong>{say("Pending")}{" "}</strong>{" "}{say("on flights and needs re-ticketing on the new group's flights.")}
                  </li>
                  <li>
                    {say("Document requirements rebase onto")}{" "}{target.groupName}{say("'s package; completed documents are kept.")}
                  </li>
                  {can.viewFinance && (
                    <li>
                      {say("The payment due date moves to 14 days before")}{" "}
                      {formatDate(target.departureDate, locale)}.
                    </li>
                  )}
                </ul>

                {can.viewFinance && (
                  <Card className={`${UI_STACK.md} rounded-sm p-4`}>
                    {!rateAvailable ? (
                      <p className={UI_TEXT.caption}>
                        {target.groupName}{" "}{say("has no saved rate for")}{" "}
                        {say(ROOM_TYPE_LABELS[booking.roomOccupancyPreference])}{" "}
                        {say("occupancy — the booking keeps its current rate.")}
                      </p>
                    ) : !canReprice ? (
                      <p className={UI_TEXT.caption}>
                        {target.groupName}{" "}{say("prices")}{" "}
                        {say(ROOM_TYPE_LABELS[booking.roomOccupancyPreference])}{" "}{say("at")}{" "}
                        {formatExactCurrency(rate, currency)}{" "}{say("per person. Your role cannot change the price, so the booking keeps its current rate.")}
                      </p>
                    ) : (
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
                            {say("Reprice at")}{" "}{target.groupName}&apos;s rate
                          </span>
                          <span className={`${UI_TEXT.caption} block`}>
                            {formatExactCurrency(rate, currency)}{" "}{say("per person for")}{" "}
                            {say(ROOM_TYPE_LABELS[booking.roomOccupancyPreference])}{" "}
                            {say("occupancy.")}
                          </span>
                        </span>
                      </label>
                    )}

                    {willReprice && (
                      <div className={UI_STACK.field}>
                        <InputGroup>
                          <InputGroupAddon align={"block-start"}>
                            <InputGroupText>
                              {" "}
                              {say("Package price / person")}
                            </InputGroupText>
                          </InputGroupAddon>
                          <CurrencyInput
                            value={
                              priceOverride === null
                                ? rate
                                : parseInt(priceOverride)
                            }
                            onValueChange={(val) => {
                              setPriceOverride(String(val));
                              setError(null);
                            }}
                            className="tabular-nums"
                          />
                        </InputGroup>
                      </div>
                    )}

                    <div className={`${UI_STACK.xs} mt-1 text-xs`}>
                      <div className={UI_ROW.split}>
                        <span className="text-muted-foreground">
                          {say("Total booking value")}
                        </span>
                        <span className="tabular-nums text-foreground">
                          {formatExactCurrency(
                            booking.totalBookingValue,
                            currency,
                          )}
                          {newTotal !== booking.totalBookingValue && (
                            <> → {formatExactCurrency(newTotal, currency)}</>
                          )}
                        </span>
                      </div>
                      <div className={UI_ROW.split}>
                        <span className="text-muted-foreground">
                          {say("Amount paid")}
                        </span>
                        <span className={`tabular-nums ${TONE_TEXT.success}`}>
                          {formatExactCurrency(booking.amountPaid, currency)}
                        </span>
                      </div>
                      <div className={UI_ROW.split}>
                        <span className="text-muted-foreground">
                          {say("Outstanding balance")}
                        </span>
                        <span
                          className={cn(
                            "tabular-nums",
                            newOutstanding > 0
                              ? "text-destructive"
                              : "text-muted-foreground",
                          )}
                        >
                          {formatExactCurrency(
                            booking.outstandingBalance,
                            currency,
                          )}
                          {newOutstanding !== booking.outstandingBalance && (
                            <>
                              {" "}
                              → {formatExactCurrency(newOutstanding, currency)}
                            </>
                          )}
                        </span>
                      </div>
                    </div>
                  </Card>
                )}

                <label className="flex cursor-pointer items-start gap-2.5">
                  <Checkbox
                    checked={reissueReference}
                    onCheckedChange={(checked) =>
                      setReissueReference(checked === true)
                    }
                    className="mt-0.5"
                  />
                  <span>
                    <span className={UI_TEXT.body}>
                      {say("Reissue the booking reference as")}{" "}{target.groupCode}-BK…
                    </span>
                    <span className={`${UI_TEXT.caption} block`}>
                      {say("Leave this off to keep")}{" "}{booking.bookingReference}{say(", which the pilgrim's existing paperwork already quotes.")}
                    </span>
                  </span>
                </label>

                <div>
                  <InputGroup>
                    <InputGroupAddon align={"block-start"}>
                      <InputGroupText>{" "}{say("Reason (optional)")}</InputGroupText>
                    </InputGroupAddon>
                    <InputGroupTextarea
                      value={note}
                      onChange={(event) => setNote(event.target.value)}
                      placeholder={say("Why the booking is moving — goes on both groups' activity trails…")}
                      rows={2}
                    />
                  </InputGroup>
                </div>
              </div>
            )}

            {error && (
              <div className={`${UI_FEEDBACK.errorBanner} shrink-0`}>
                <TriangleAlert className={UI_ICON.lead} />
                <span>{error}</span>
              </div>
            )}
          </div>
        )}

        <DialogFooter className="flex-row justify-between sm:justify-between">
          <div>
            {step === 2 && (
              <Button
                variant="ghost"
                onClick={() => {
                  setStep(1);
                  setError(null);
                }}
              >
                <ArrowLeft className={UI_ICON.md} />
                {say("Back")}
              </Button>
            )}
          </div>
          <div className={UI_ROW.default}>
            <Button variant="ghost" onClick={onClose} disabled={isPending}>
              {say("Cancel")}
            </Button>
            {step === 2 && (
              <Button
                disabled={isPending || !booking || !target || belowCollected}
                onClick={submit}
              >
                {isPending && <Loader2 className="animate-spin" />}
                {say("Move Booking")}
              </Button>
            )}
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

function StepChip({
  index,
  label,
  active,
  done,
  onClick,
}: {
  index: number;
  label: string;
  active: boolean;
  done: boolean;
  onClick?: () => void;
}) {
  return (
    <div
      className={cn(UI_ROW.default, done && "cursor-pointer")}
      onClick={done ? onClick : undefined}
    >
      <span
        className={cn(
          "size-5 rounded-full text-xs font-semibold flex items-center justify-center",
          active
            ? "bg-primary-solid text-white"
            : done
              ? TONE_CLASS.success
              : "bg-muted text-muted-foreground",
        )}
      >
        {done ? <Check className={UI_ICON.xs} /> : index}
      </span>
      <span
        className={cn(
          "text-xs",
          active ? "text-foreground font-medium" : "text-muted-foreground",
        )}
      >
        {label}
      </span>
    </div>
  );
}

export default MoveBookingDialog;
