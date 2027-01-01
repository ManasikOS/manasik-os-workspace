"use client";

import { useTranslations } from "next-intl";
import { useDataLabel } from "@/lib/i18n/use-data-label";
import { ChevronDown, Utensils } from "lucide-react";
import { useRef, useState, type ReactElement, type ReactNode } from "react";

import { SelectMenu } from "@/app/(main)/departure-groups/components/add-booking-sheet";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover";
import { UI_ICON, UI_TEXT } from "@/design-tokens";
import type { StaffRole } from "@/lib/access/departure-groups-access";

import type {
  DepartureGroupAccommodation,
  DepartureGroupBooking,
  DepartureGroupManifestRow,
  DepartureGroupPricing,
} from "../../../types";
import { ROOM_TYPE_LABELS } from "../../../utils";
import ChangeRoomPreferenceDialog, {
  type RoomChangeDraft,
} from "../change-room-preference-dialog";
import MealPlanDialog from "../customisation/dialogs/meal-plan-dialog";

/**
 * Small changes made straight from a booking row. Full per-traveller overrides
 * belong to the Customize Traveller sheet; these reuse its forms, so saving
 * behaves the same from either place.
 */
function RowPopover({
  trigger,
  title,
  description,
  align = "end",
  busy,
  children,
}: {
  trigger: ReactElement;
  title: string;
  description: ReactNode;
  align?: "start" | "end";
  /** Set while a save is in flight, so its outcome cannot be dismissed unseen. */
  busy?: React.RefObject<boolean>;
  children: (close: () => void) => ReactNode;
}) {
  const [open, setOpen] = useState(false);

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        if (next || !busy?.current) setOpen(next);
      }}
    >
      {/* The row behind is clickable: keep its navigation from firing. */}
      <PopoverTrigger
        render={trigger}
        onClick={(event) => event.stopPropagation()}
        onKeyDown={(event) => event.stopPropagation()}
      />
      {/* React events bubble out of the portal to the row, so stop them here. */}
      <PopoverContent
        align={align}
        className="max-h-(--available-height) w-104 max-w-[calc(100vw-2rem)] pb-1 text-left whitespace-normal"
        onClick={(event) => event.stopPropagation()}
        onKeyDown={(event) => event.stopPropagation()}
        onContextMenu={(event) => event.stopPropagation()}
      >
        <PopoverHeader>
          <PopoverTitle>{title}</PopoverTitle>
          <PopoverDescription>{description}</PopoverDescription>
        </PopoverHeader>
        {children(() => setOpen(false))}
      </PopoverContent>
    </Popover>
  );
}

export function RoomPreferencePopover({
  booking,
  travellers,
  pricing,
  role,
  onReviewFullImpact,
  onSaved,
}: {
  booking: DepartureGroupBooking;
  travellers: DepartureGroupManifestRow[];
  pricing: DepartureGroupPricing;
  role: StaffRole;
  onReviewFullImpact?: (draft: RoomChangeDraft) => void;
  onSaved?: (bookingId: string, message: string) => void;
}) {
  const td = useTranslations("detail");
  const say = useDataLabel();
  const busy = useRef(false);
  return (
    <RowPopover
      title={say("Room preference")}
      align="start"
      busy={busy}
      description={
        <>
          {booking.bookingReference} · {booking.primaryContactName}
          <span className="block font-medium text-foreground">
            {booking.travellerCount === 1
              ? say("Applies to 1 traveller")
              : td("appliesToAll", { count: booking.travellerCount })}
          </span>
        </>
      }
      trigger={
        <Button
          data-room-booking={booking.id}
          variant="outline"
          size="sm"
          className="h-auto gap-2 py-1 text-left shadow-none! bg-transparent! ring-0 border-none!"
          aria-label={td("changeRoomPreference", { room: say(ROOM_TYPE_LABELS[booking.roomOccupancyPreference]), reference: booking.bookingReference })}
        >
          <span>
            <span className={`${UI_TEXT.micro} block`}>{say("Room preference")}</span>
            {say(ROOM_TYPE_LABELS[booking.roomOccupancyPreference])}

          </span>
          <ChevronDown className={UI_ICON.smMuted} />
        </Button>
      }
    >
      {(close) => (
        <ChangeRoomPreferenceDialog
          booking={booking}
          travellers={travellers}
          pricing={pricing}
          role={role}
          open
          onClose={close}
          embedded
          onBusyChange={(next) => (busy.current = next)}
          onSaved={onSaved}
          onReviewFullImpact={
            onReviewFullImpact &&
            ((draft) => {
              close();
              onReviewFullImpact(draft);
            })
          }
        />
      )}
    </RowPopover>
  );
}

function MealPlanForm({
  travellers,
  departureGroupId,
  accommodations,
  onClose,
}: {
  travellers: DepartureGroupManifestRow[];
  departureGroupId: string;
  accommodations: DepartureGroupAccommodation[];
  onClose: () => void;
}) {
  const say = useDataLabel();
  // A meal plan is a change for one traveller, so a family booking has to say who.
  const [travellerId, setTravellerId] = useState(travellers[0].id);
  const traveller =
    travellers.find((t) => t.id === travellerId) ?? travellers[0];

  return (
    <>
      {travellers.length > 1 && (
        <SelectMenu
          label={say("Traveller")}
          value={traveller.id}
          onChange={setTravellerId}
          options={travellers.map((t) => ({ value: t.id, label: t.fullName }))}
        />
      )}
      <MealPlanDialog
        key={traveller.id}
        row={traveller}
        departureGroupId={departureGroupId}
        accommodations={accommodations}
        open
        onClose={onClose}
        embedded
      />
    </>
  );
}

export function MealPlanPopover({
  booking,
  travellers,
  departureGroupId,
  accommodations,
}: {
  booking: DepartureGroupBooking;
  travellers: DepartureGroupManifestRow[];
  departureGroupId: string;
  accommodations: DepartureGroupAccommodation[];
}) {
  const td = useTranslations("detail");
  const say = useDataLabel();
  const active = travellers.filter((t) => t.seatStatus !== "CANCELLED");
  if (!active.length) return null;

  return (
    <RowPopover
      title={say("Meal plan change")}
      description={`${booking.bookingReference} · ${active.length === 1 ? active[0].fullName : booking.primaryContactName}`}
      trigger={
        <Button
          variant="ghost"
          size="icon"
          title={say("Meal plan change")}
          aria-label={td("changeMealPlan", { reference: booking.bookingReference })}
        >
          <Utensils />
        </Button>
      }
    >
      {(close) => (
        <MealPlanForm
          travellers={active}
          departureGroupId={departureGroupId}
          accommodations={accommodations}
          onClose={close}
        />
      )}
    </RowPopover>
  );
}
