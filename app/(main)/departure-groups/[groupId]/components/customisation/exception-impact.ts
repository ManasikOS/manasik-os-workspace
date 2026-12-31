/**
 * What one traveller's exceptions have changed, area by area. Declined and cancelled requests change
 * nothing, so they are left out.
 */

import type {
  DepartureGroupAccommodation,
  DepartureGroupFlight,
  DepartureGroupManifestRow,
  DepartureGroupTabId,
  DepartureGroupTransport,
  PilgrimDeviation,
} from "../../../types";
import { DEVIATION_BY_TYPE } from "./deviation-registry";

export interface ImpactArea {
  key: "ticketing" | "rooming" | "transport" | "readiness" | "charges" | "balance";
  label: string;
  /** One line per thing that differs from the group arrangement. Empty when nothing does. */
  changes: string[];
  /** Where this stands now. */
  current: string;
  tab: DepartureGroupTabId;
  linkLabel: string;
}

const TRANSPORT_TYPES = new Set(["PRIVATE_TRANSFER", "PICKUP_POINT"]);

const words = (value: string) => value.charAt(0) + value.slice(1).toLowerCase().replaceAll("_", " ");
const describe = (deviation: PilgrimDeviation) => `${deviation.summary} (${words(deviation.status)})`;

export function buildExceptionImpact(input: {
  row: DepartureGroupManifestRow;
  flights: DepartureGroupFlight[];
  accommodations: DepartureGroupAccommodation[];
  transports: DepartureGroupTransport[];
  /** Null for roles that may not see traveller pricing. */
  money: ((amount: number) => string) | null;
  /** Null for roles that may not see finance. */
  balance: ((amount: number) => string) | null;
}): ImpactArea[] {
  const { row, flights, accommodations, transports, money, balance } = input;
  const active = row.deviations.filter((d) => d.status !== "DECLINED" && d.status !== "CANCELLED");

  const flightChanges = active.filter((d) => d.linkedFlightId || DEVIATION_BY_TYPE[d.deviationType]?.family === "flight");
  const roomChanges = active.filter((d) => d.linkedAccommodationId || DEVIATION_BY_TYPE[d.deviationType]?.family === "accommodation");
  const transportChanges = active.filter((d) => d.linkedTransportId || TRANSPORT_TYPES.has(d.deviationType));
  const blocking = active.filter((d) => d.blocksDeparture && d.status !== "ARRANGED");

  const linked = (ids: (string | null)[], names: { id: string; name: string }[]) =>
    names.filter((entry) => ids.includes(entry.id)).map((entry) => `Affects ${entry.name}`);

  const areas: ImpactArea[] = [
    {
      key: "ticketing",
      label: "Ticketing",
      changes: [
        ...flightChanges.map(describe),
        ...linked(flightChanges.map((d) => d.linkedFlightId), flights.map((f) => ({ id: f.id, name: `${f.airline} ${f.flightNumber ?? ""}`.trim() }))),
      ],
      current: `Ticket: ${words(row.flightStatus)}`,
      tab: "flights",
      linkLabel: "Flights",
    },
    {
      key: "rooming",
      label: "Rooming",
      changes: [
        ...(row.roomOccupancyType && row.roomOccupancyType !== row.roomTypePreference
          ? [`Occupancy ${words(row.roomOccupancyType)}; the booking is ${words(row.roomTypePreference)}`]
          : []),
        ...roomChanges.map(describe),
        ...linked(roomChanges.map((d) => d.linkedAccommodationId), accommodations.map((a) => ({ id: a.id, name: a.hotelName }))),
      ],
      current: `Room: ${words(row.roomAssignmentStatus)}`,
      tab: "hotels",
      linkLabel: "Hotels and rooms",
    },
    {
      key: "transport",
      label: "Transport",
      changes: [
        ...transportChanges.map(describe),
        ...linked(transportChanges.map((d) => d.linkedTransportId), transports.map((t) => ({ id: t.id, name: t.routeLabel }))),
      ],
      current: transportChanges.length ? "Differs from the group routes" : "On the group routes",
      tab: "transport",
      linkLabel: "Transport",
    },
    {
      key: "readiness",
      label: "Readiness",
      changes: blocking.map((d) => `Holds departure: ${describe(d)}`),
      current: `Documents ${row.documentsCompleted} of ${row.documentsRequired} · Visa ${words(row.visaStatus).toLowerCase()}`,
      tab: "documents",
      linkLabel: "Documents and visa",
    },
  ];

  if (money) {
    const extra = row.charges.filter((c) => !c.voidedAt && c.chargeType !== "BASE_FARE");
    areas.push({
      key: "charges",
      label: "Charges",
      changes: extra.map((c) => `${c.label}: ${money(c.amount * c.quantity)}${c.requiresApproval && !c.approvedAt ? " (awaiting approval)" : ""}`),
      current: extra.length ? `Net change ${money(extra.reduce((sum, c) => sum + c.amount * c.quantity, 0))}` : "Base fare only",
      tab: "payments",
      linkLabel: "Payments",
    });
  }
  if (balance) {
    areas.push({
      key: "balance",
      label: "Outstanding balance",
      changes: [],
      current: `${balance(row.outstandingBalance)} on the whole booking ${row.bookingReference}`,
      tab: "payments",
      linkLabel: "Payments",
    });
  }
  return areas;
}
