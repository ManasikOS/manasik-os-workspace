"use client";

import { useTranslations } from "next-intl";
import { useDataLabel } from "@/lib/i18n/use-data-label";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import React from "react";

import { ActorChip } from "@/components/ui/copilot-mark";
import {
  BOOKING_STATUS_LABELS,
  DEVIATION_STATUS_LABELS,
  DOCUMENT_STATUS_LABELS,
  FLIGHT_PILGRIM_STATUS_LABELS,
  FLIGHT_STATUS_LABELS,
  GROUP_STATUS_LABELS,
  JOURNEY_TYPE_LABELS,
  PAYMENT_STATUS_LABELS,
  READINESS_ITEM_STATUS_LABELS,
  READINESS_STATUS_LABELS,
  ROOM_STATUS_LABELS,
  SALES_STATUS_LABELS,
  SEAT_STATUS_LABELS,
  SUPPLIER_STATUS_LABELS,
  TASK_STATUS_LABELS,
  TONE_BAR,
  TONE_CLASS,
  VISA_STATUS_LABELS,
  bookingTone,
  deviationTone,
  documentTone,
  flightTone,
  groupStatusTone,
  paymentTone,
  percentTone,
  pilgrimFlightTone,
  readinessItemTone,
  readinessTone,
  roomTone,
  salesTone,
  seatTone,
  supplierTone,
  taskTone,
  visaTone,
  type Tone,
} from "../utils";
import type {
  BookingStatus,
  DepartureGroupStatus,
  DeviationStatus,
  DocumentStatus,
  FlightStatus,
  GroupJourneyType,
  GroupReadinessStatus,
  GroupSalesStatus,
  PilgrimFlightStatus,
  PilgrimPaymentStatus,
  PilgrimVisaStatus,
  ReadinessItemStatus,
  RoomStatus,
  SeatStatus,
  SupplierStatus,
  TaskStatus,
} from "../types";
import { UI_STACK, UI_TEXT } from "@/design-tokens";

/**
 * One badge shape for the whole module. Only a state that needs attention
 * (warning or danger) is tinted; every other state is plain text, so the tinted
 * ones stand out. The label is always rendered. `filled` tints every tone and
 * evens the height, for a header where the statuses sit side by side as a set.
 */
function ToneBadge({
  tone,
  label,
  className,
  filled,
}: {
  tone: Tone;
  label: string;
  className?: string;
  filled?: boolean;
}) {
  const flagged = filled || tone === "warning" || tone === "danger";
  return (
    <Badge
      className={cn(
        "inline-flex items-center gap-1.5 px-3 py-3 rounded-sm text-sm font-medium border-none",
        flagged ? TONE_CLASS[tone] : "justify-start bg-transparent px-0 text-foreground",
        filled && "h-6 px-2.5 py-0",
        className,
      )}
    >
      {label}
    </Badge>
  );
}

export function JourneyTypeBadge({
  value,
  filled,
}: {
  value: GroupJourneyType;
  filled?: boolean;
}) {
  const say = useDataLabel();
  return (
    <ToneBadge
      tone={"neutral"}
      label={say(JOURNEY_TYPE_LABELS[value])}
      filled={filled}
    />
  );
}

export function SalesStatusBadge({
  value,
  filled,
}: {
  value: GroupSalesStatus;
  filled?: boolean;
}) {
  const say = useDataLabel();
  return (
    <ToneBadge
      tone={salesTone(value)}
      label={say(SALES_STATUS_LABELS[value])}
      filled={filled}
    />
  );
}

export function GroupStatusBadge({
  value,
  filled,
}: {
  value: DepartureGroupStatus;
  filled?: boolean;
}) {
  const say = useDataLabel();
  return (
    <ToneBadge
      tone={groupStatusTone(value)}
      label={say(GROUP_STATUS_LABELS[value])}
      filled={filled}
    />
  );
}

export function DepartureNotRecordedBadge({ filled }: { filled?: boolean }) {
  const say = useDataLabel();
  return (
    <ToneBadge tone="warning" label={say("Departure not recorded")} filled={filled} />
  );
}

export function ReadinessStatusBadge({
  value,
  filled,
}: {
  value: GroupReadinessStatus;
  filled?: boolean;
}) {
  const say = useDataLabel();
  return (
    <ToneBadge
      tone={readinessTone(value)}
      label={say(READINESS_STATUS_LABELS[value])}
      filled={filled}
    />
  );
}

export function ReadinessItemStatusBadge({
  value,
}: {
  value: ReadinessItemStatus;
}) {
  const say = useDataLabel();
  return (
    <ToneBadge
      tone={readinessItemTone(value)}
      label={say(READINESS_ITEM_STATUS_LABELS[value])}
    />
  );
}

export function SupplierStatusBadge({ value }: { value: SupplierStatus }) {
  const say = useDataLabel();
  return (
    <ToneBadge
      tone={supplierTone(value)}
      label={say(SUPPLIER_STATUS_LABELS[value])}
    />
  );
}

export function FlightStatusBadge({ value }: { value: FlightStatus }) {
  const say = useDataLabel();
  return (
    <ToneBadge tone={flightTone(value)} label={say(FLIGHT_STATUS_LABELS[value])} />
  );
}

export function BookingStatusBadge({ value }: { value: BookingStatus }) {
  const say = useDataLabel();
  return (
    <ToneBadge tone={bookingTone(value)} label={say(BOOKING_STATUS_LABELS[value])} />
  );
}

export function SeatStatusBadge({ value }: { value: SeatStatus }) {
  const say = useDataLabel();
  return <ToneBadge tone={seatTone(value)} label={say(SEAT_STATUS_LABELS[value])} />;
}

export function DocumentStatusBadge({ value }: { value: DocumentStatus }) {
  const say = useDataLabel();
  return (
    <ToneBadge
      tone={documentTone(value)}
      label={say(DOCUMENT_STATUS_LABELS[value])}
    />
  );
}

export function VisaStatusBadge({ value }: { value: PilgrimVisaStatus }) {
  const say = useDataLabel();
  return <ToneBadge tone={visaTone(value)} label={say(VISA_STATUS_LABELS[value])} />;
}

export function PaymentStatusBadge({ value }: { value: PilgrimPaymentStatus }) {
  const say = useDataLabel();
  return (
    <ToneBadge
      tone={paymentTone(value)}
      className="w-full"
      label={say(PAYMENT_STATUS_LABELS[value])}
    />
  );
}

export function PilgrimFlightStatusBadge({
  value,
}: {
  value: PilgrimFlightStatus;
}) {
  const say = useDataLabel();
  return (
    <ToneBadge
      tone={pilgrimFlightTone(value)}
      label={say(FLIGHT_PILGRIM_STATUS_LABELS[value])}
    />
  );
}

export function RoomStatusBadge({ value }: { value: RoomStatus }) {
  const say = useDataLabel();
  return <ToneBadge tone={roomTone(value)} label={say(ROOM_STATUS_LABELS[value])} />;
}

export function DeviationStatusBadge({
  value,
  className,
}: {
  value: DeviationStatus;
  className?: string;
}) {
  const say = useDataLabel();
  return (
    <ToneBadge
      tone={deviationTone(value)}
      label={say(DEVIATION_STATUS_LABELS[value])}
      className={className}
    />
  );
}

export function TaskStatusBadge({ value }: { value: TaskStatus }) {
  const say = useDataLabel();
  return <ToneBadge tone={taskTone(value)} label={say(TASK_STATUS_LABELS[value])} />;
}

/** Matches the dashboard's readiness bars. */
export function ProgressBar({
  percent,
  tone,
  className,
}: {
  percent: number;
  tone?: Tone;
  className?: string;
}) {
  const resolved = tone ?? percentTone(percent);
  return (
    <div
      className={cn(
        "w-full bg-muted h-1.5 rounded-full overflow-hidden border border-muted-foreground/2",
        className,
      )}
      role="progressbar"
      aria-valuenow={percent}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div
        className={cn(
          "h-full rounded-full transition-all duration-500",
          TONE_BAR[resolved],
        )}
        style={{ width: `${Math.min(Math.max(percent, 0), 100)}%` }}
      />
    </div>
  );
}

/** Person chip used for guides and owners across the module. */
export function PersonChip({
  name,
  fallback = "Unassigned",
}: {
  name: string | null;
  fallback?: string;
}) {
  const say = useDataLabel();
  return <ActorChip name={name} fallback={say(fallback)} />;
}

/** Consistent empty state for tabs and tables. */
export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon?: React.ReactNode;
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className={`${UI_STACK.sm} items-center justify-center py-12 text-center`}>
      {icon && <div className="text-muted-foreground/60">{icon}</div>}
      <p className={UI_TEXT.bodyStrong}>{title}</p>
      {description && (
        <p className={`${UI_TEXT.meta} max-w-sm`}>{description}</p>
      )}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

/** Shown instead of a tab's contents when the role lacks the capability. */
export function PermissionDenied({ what }: { what: string }) {
  const say = useDataLabel();
  const tGroups = useTranslations("groups");
  return (
    <EmptyState
      title={say("You do not have access to this section")}
      description={tGroups("restricted", { what: say(what) })}
    />
  );
}
