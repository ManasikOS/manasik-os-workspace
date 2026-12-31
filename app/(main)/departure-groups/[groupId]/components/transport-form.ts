/**
 * The Add/Edit Transport Route form's values, and the text worked out from them:
 * the generated route label and each collapsed section's summary.
 */

import { format } from "date-fns";

import { colomboDateTimeInput } from "@/lib/date";

import type { DepartureGroupTransport, SupplierStatus } from "../../types";
import { formatLedgerAmount, SUPPLIER_STATUS_LABELS } from "../../utils";

export const VEHICLE_LABELS = {
  COACH: "Coach",
  VAN: "Van",
  PRIVATE_CAR: "Private car",
  TRAIN: "Train",
  OTHER: "Other",
} as const;

export type VehicleType = keyof typeof VEHICLE_LABELS;

export interface TransportFormValues {
  origin: string;
  destination: string;
  /** Null while the label follows origin and destination. */
  customLabel: string | null;
  /** Colombo wall-clock time, `yyyy-MM-ddTHH:mm`. */
  pickupAt: string;
  pickupLocation: string;
  passengerCount: string;
  vehicleType: VehicleType;
  vehicleCapacity: string;
  supplierId: string | null;
  supplierName: string;
  status: SupplierStatus;
  bookingReference: string;
  driverName: string;
  driverPhone: string;
  coordinatorName: string;
  coordinatorPhone: string;
  internalCost: string;
  notes: string;
}

/** `Origin → Destination`, or nothing until both ends are known. */
export function autoRouteLabel(origin: string, destination: string): string {
  const from = origin.trim();
  const to = destination.trim();
  return from && to ? `${from} → ${to}` : "";
}

export function routeLabelOf(values: TransportFormValues): string {
  return (
    values.customLabel ?? autoRouteLabel(values.origin, values.destination)
  ).trim();
}

const numberText = (value: number | null | undefined) =>
  value != null ? String(value) : "";

/** A booking reference for a route that has none yet. Staff can overwrite it. */
export function generateTransportReference(): string {
  return `TRN-${Math.random().toString(36).slice(2, 8).toUpperCase().padEnd(6, "0")}`;
}

export function toFormValues(
  transport: DepartureGroupTransport | null,
  newReference = "",
): TransportFormValues {
  const origin = transport?.origin ?? "";
  const destination = transport?.destination ?? "";
  const label = transport?.routeLabel ?? "";
  const followsRoute =
    !label || label === autoRouteLabel(origin, destination);

  return {
    origin,
    destination,
    customLabel: followsRoute ? null : label,
    pickupAt: transport?.pickupAt
      ? colomboDateTimeInput(transport.pickupAt)
      : "",
    pickupLocation: transport?.pickupLocation ?? "",
    passengerCount: numberText(transport?.passengerCount),
    vehicleType: transport?.vehicleType ?? "COACH",
    vehicleCapacity: numberText(transport?.vehicleCapacity),
    supplierId: transport?.supplierId ?? null,
    supplierName: transport?.supplierName ?? "",
    status: transport?.status ?? "NOT_REQUESTED",
    bookingReference: transport?.bookingReference || newReference,
    driverName: transport?.driverName ?? "",
    driverPhone: transport?.driverPhone ?? "",
    coordinatorName: transport?.coordinatorName ?? "",
    coordinatorPhone: transport?.coordinatorPhone ?? "",
    internalCost: numberText(transport?.internalCost),
    notes: transport?.notes ?? "",
  };
}

/** A whole, non-negative count, or undefined when the box is empty. */
export function toCount(text: string): number | undefined {
  return text.trim() ? Math.max(0, Math.round(Number(text))) : undefined;
}

export function seatAllocation(values: TransportFormValues) {
  const passengers = toCount(values.passengerCount);
  const capacity = toCount(values.vehicleCapacity);
  if (passengers === undefined || !capacity) return null;
  return { passengers, capacity, remaining: capacity - passengers };
}

export function journeySummary(values: TransportFormValues): [string, string] {
  return [
    routeLabelOf(values) || "Route not set",
    values.pickupAt
      ? format(new Date(values.pickupAt), "d MMMM · h:mm a")
      : "No pickup time",
  ];
}

export function vehicleSummary(values: TransportFormValues): string {
  const vehicle = VEHICLE_LABELS[values.vehicleType];
  const seats = seatAllocation(values);
  if (seats) {
    const allocated = `${vehicle} · ${seats.passengers} of ${seats.capacity} seats allocated`;
    return seats.remaining < 0
      ? `${allocated} · ${-seats.remaining} over capacity`
      : allocated;
  }
  const passengers = toCount(values.passengerCount);
  if (passengers !== undefined) return `${vehicle} · ${passengers} passengers`;
  const capacity = toCount(values.vehicleCapacity);
  if (capacity !== undefined) return `${vehicle} · ${capacity} seats`;
  return vehicle;
}

export function supplierSummary(values: TransportFormValues): string {
  return [
    values.supplierName.trim() || "No supplier assigned",
    SUPPLIER_STATUS_LABELS[values.status],
    values.bookingReference.trim(),
  ]
    .filter(Boolean)
    .join(" · ");
}

export function contactsSummary(values: TransportFormValues): string {
  const contact = (role: string, name: string, phone: string) => {
    if (name.trim()) return `${role}: ${name.trim()}`;
    return `${role} ${phone.trim() ? "assigned" : "not assigned"}`;
  };
  const anyone = [
    values.driverName,
    values.driverPhone,
    values.coordinatorName,
    values.coordinatorPhone,
  ].some((value) => value.trim());
  if (!anyone) return "No contacts assigned";

  return [
    contact("Driver", values.driverName, values.driverPhone),
    contact("Coordinator", values.coordinatorName, values.coordinatorPhone),
  ].join(" · ");
}

export function costSummary(
  values: TransportFormValues,
  canViewCost: boolean,
): string {
  const cost =
    canViewCost && values.internalCost.trim()
      ? formatLedgerAmount(Number(values.internalCost))
      : "";
  const notes = values.notes.trim() ? "Notes added" : "";
  const summary = [cost, notes].filter(Boolean).join(" · ");
  if (summary) return summary;
  return canViewCost ? "No cost or notes added" : "No notes added";
}
