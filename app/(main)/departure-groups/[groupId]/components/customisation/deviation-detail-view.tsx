"use client";

import { useLocale } from "next-intl";
import { useDataLabel } from "@/lib/i18n/use-data-label";
import type { DeviationDetail, PilgrimDeviation } from "../../../types";
import { ROOM_TYPE_LABELS, formatDate } from "../../../utils";
import { UI_TEXT } from "@/design-tokens";

interface DeviationDetailViewProps {
  deviation: PilgrimDeviation;
}

function DetailRow({ label, value }: { label: string; value: string | null | undefined }) {
  if (!value) return null;
  return (
    <span className={UI_TEXT.caption}>
      <span className="text-muted-foreground/70">{label}:</span> {value}
    </span>
  );
}

export default function DeviationDetailView({ deviation }: DeviationDetailViewProps) {
  const locale = useLocale();
  const say = useDataLabel();
  const d = deviation.detail;
  if (!("kind" in d)) return null;
  const detail = d as DeviationDetail;

  switch (detail.kind) {
    case "ROOM_TYPE":
      return (
        <div className="flex flex-wrap gap-x-3 gap-y-0.5">
          <DetailRow label={say("Room type")} value={say(ROOM_TYPE_LABELS[detail.roomType])} />
        </div>
      );

    case "EXTRA_NIGHTS":
      return (
        <div className="flex flex-wrap gap-x-3 gap-y-0.5">
          <DetailRow label={say("City")} value={detail.city} />
          <DetailRow label={say("Nights")} value={String(detail.nights)} />
          <DetailRow label={say("Side")} value={detail.side === "BEFORE" ? "Before group" : "After group"} />
          {detail.checkInDate && <DetailRow label="Check-in" value={formatDate(detail.checkInDate, locale)} />}
          {detail.checkOutDate && <DetailRow label="Check-out" value={formatDate(detail.checkOutDate, locale)} />}
        </div>
      );

    case "HOTEL_UPGRADE":
      return (
        <div className="flex flex-wrap gap-x-3 gap-y-0.5">
          <DetailRow label={say("City")} value={detail.city} />
          <DetailRow label={say("Hotel")} value={detail.hotelName} />
          {detail.supplierName && <DetailRow label={say("Supplier")} value={detail.supplierName} />}
          {detail.distanceDescription && <DetailRow label={say("Distance")} value={detail.distanceDescription} />}
          {detail.checkInDate && <DetailRow label="Check-in" value={formatDate(detail.checkInDate, locale)} />}
          {detail.checkOutDate && <DetailRow label="Check-out" value={formatDate(detail.checkOutDate, locale)} />}
        </div>
      );

    case "MEAL_PLAN":
      return <DetailRow label={say("Meal plan")} value={detail.mealPlan} />;

    case "ROOMMATE_REQUEST":
      return (
        <div className="flex flex-wrap gap-x-3 gap-y-0.5">
          <DetailRow label={say("With")} value={`${detail.withPilgrimIds.length} traveller(s)`} />
          {detail.note && <DetailRow label={say("Note")} value={detail.note} />}
        </div>
      );

    case "OWN_FLIGHT":
      return (
        <div className="flex flex-wrap gap-x-3 gap-y-0.5">
          <DetailRow label={say("Direction")} value={detail.direction} />
          <DetailRow label={say("Airline")} value={detail.airline} />
          {detail.flightNumber && <DetailRow label={say("Flight")} value={detail.flightNumber} />}
          {detail.pnr && <DetailRow label={say("PNR")} value={detail.pnr} />}
          {detail.originAirportCode && detail.destinationAirportCode && (
            <DetailRow label={say("Route")} value={`${detail.originAirportCode} → ${detail.destinationAirportCode}`} />
          )}
          {detail.departureAt && <DetailRow label={say("Departs")} value={formatDate(detail.departureAt, locale)} />}
          <DetailRow label={say("Arrives with group")} value={detail.arrivesWithGroup ? "Yes" : "No"} />
        </div>
      );

    case "LAND_ONLY":
      return (
        <div className="flex flex-wrap gap-x-3 gap-y-0.5">
          <DetailRow label={say("Replaces")} value={`${detail.replacesFlightIds.length} flight(s)`} />
          {detail.note && <DetailRow label={say("Note")} value={detail.note} />}
        </div>
      );

    case "CABIN_UPGRADE":
      return (
        <div className="flex flex-wrap gap-x-3 gap-y-0.5">
          <DetailRow label={say("From")} value={detail.fromCabin} />
          <DetailRow label={say("To")} value={detail.toCabin} />
          {detail.pnr && <DetailRow label={say("PNR")} value={detail.pnr} />}
        </div>
      );

    case "SEAT_PREFERENCE":
      return (
        <div className="flex flex-wrap gap-x-3 gap-y-0.5">
          <DetailRow label={say("Preference")} value={detail.preference.replace(/_/g, " ").toLowerCase()} />
          {detail.note && <DetailRow label={say("Note")} value={detail.note} />}
        </div>
      );

    case "EXTENDED_STAY":
      return (
        <div className="flex flex-wrap gap-x-3 gap-y-0.5">
          <DetailRow label={say("New return")} value={formatDate(detail.newReturnDate, locale)} />
          <DetailRow label={say("Arrangement")} value={detail.onwardArrangement} />
        </div>
      );

    case "ITINERARY_OPT_OUT":
      return (
        <div className="flex flex-wrap gap-x-3 gap-y-0.5">
          <DetailRow label={say("Days opted out")} value={String(detail.itineraryItemIds.length)} />
          {detail.reason && <DetailRow label={say("Reason")} value={detail.reason} />}
        </div>
      );

    case "ITINERARY_ADDITION":
      return (
        <div className="flex flex-wrap gap-x-3 gap-y-0.5">
          <DetailRow label={say("Activity")} value={detail.title} />
          {detail.dayNumber && <DetailRow label={say("Day")} value={String(detail.dayNumber)} />}
          <DetailRow label={say("Location")} value={detail.location} />
          {detail.supplierName && <DetailRow label={say("Supplier")} value={detail.supplierName} />}
        </div>
      );

    case "SERVICE_ADDON":
      return (
        <div className="flex flex-wrap gap-x-3 gap-y-0.5">
          {detail.addonCode && <DetailRow label="Add-on" value={detail.addonCode} />}
          <DetailRow label={say("Qty")} value={String(detail.quantity)} />
          {detail.note && <DetailRow label={say("Note")} value={detail.note} />}
        </div>
      );

    case "PRIVATE_TRANSFER":
      return (
        <div className="flex flex-wrap gap-x-3 gap-y-0.5">
          <DetailRow label={say("Route")} value={detail.route} />
          <DetailRow label={say("Vehicle")} value={detail.vehicleType.toLowerCase()} />
          {detail.pickupAt && <DetailRow label={say("Pickup")} value={formatDate(detail.pickupAt, locale)} />}
        </div>
      );

    case "PICKUP_POINT":
      return (
        <div className="flex flex-wrap gap-x-3 gap-y-0.5">
          <DetailRow label={say("Pickup")} value={detail.pickupLocation} />
          {detail.pickupAt && <DetailRow label={say("Time")} value={formatDate(detail.pickupAt, locale)} />}
        </div>
      );

    case "DOCUMENT_REQUIREMENT":
      return (
        <div className="flex flex-wrap gap-x-3 gap-y-0.5">
          <DetailRow label={say("Document")} value={detail.documentName} />
          <DetailRow label={say("Required by")} value={detail.requiredByStage.replace(/_/g, " ").toLowerCase()} />
        </div>
      );

    case "ASSISTANCE":
      return (
        <div className="flex flex-wrap gap-x-3 gap-y-0.5">
          <DetailRow label={say("Type")} value={detail.assistanceType.toLowerCase()} />
          <DetailRow label={say("Details")} value={detail.details} />
        </div>
      );

    case "OTHER":
      return <DetailRow label={say("Note")} value={detail.note} />;

    default:
      return null;
  }
}
