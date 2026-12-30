/**
 * Pure "is it actually done?" rules for Operations. A green state here must come from a recorded
 * confirmation, never from the absence of a detected risk.
 */

/** Statuses that mean the supplier has really committed, by kind of service. A held flight is not confirmed. */
const CONFIRMED_STATUSES: Record<string, readonly string[]> = {
  FLIGHT: ["CONFIRMED", "TICKETED"],
  ACCOMMODATION: ["CONFIRMED", "COMPLETED"],
  TRANSPORT: ["CONFIRMED", "COMPLETED"],
};

export function isSupplierConfirmed(row: { serviceKind: string; status: string }): boolean {
  return (CONFIRMED_STATUSES[row.serviceKind] ?? []).includes(row.status);
}

export function isSupplierPending(row: { serviceKind: string; status: string }): boolean {
  return row.status !== "CANCELLED" && !isSupplierConfirmed(row);
}

export type FlightIssueKind = "OVERDUE" | "AT_RISK" | "SEATS_SHORT" | "NAME_MISMATCH";

export interface FlightIssue {
  kind: FlightIssueKind;
  label: string;
}

export interface FlightIssueInput {
  ticketingDeadline: string | null;
  seatsHeld: number;
  seatsTicketed: number;
  /** Seats held across every live booking on the same sector (group + direction). */
  sectorSeatsHeld: number;
  /** Travellers who need a seat on this sector. */
  sectorDemand: number;
  nameMismatchCount: number;
  nowMs: number;
  riskDays: number;
}

/** Every problem on one flight, most urgent first. Ticketing, capacity and name issues can all be true at once. */
export function flightIssues(input: FlightIssueInput): FlightIssue[] {
  const issues: FlightIssue[] = [];
  const deadline = input.ticketingDeadline ? Date.parse(input.ticketingDeadline) : null;
  // A ticket is owed for every traveller on the sector, and for every held seat.
  const pending = Math.max(input.seatsHeld - input.seatsTicketed, 0);

  if (deadline !== null && pending > 0) {
    if (deadline < input.nowMs) {
      issues.push({ kind: "OVERDUE", label: `Ticketing deadline passed with ${pending} ticket(s) pending` });
    } else if ((deadline - input.nowMs) / 86_400_000 <= input.riskDays) {
      const daysLeft = Math.max(0, Math.ceil((deadline - input.nowMs) / 86_400_000));
      issues.push({ kind: "AT_RISK", label: `${pending} ticket(s) pending, deadline in ${daysLeft} day(s)` });
    }
  }

  const short = input.sectorDemand - input.sectorSeatsHeld;
  if (short > 0) {
    issues.push({ kind: "SEATS_SHORT", label: `${short} traveller(s) on this sector without a held seat` });
  }

  if (input.nameMismatchCount > 0) {
    issues.push({
      kind: "NAME_MISMATCH",
      label: `${input.nameMismatchCount} passenger name mismatch${input.nameMismatchCount === 1 ? "" : "es"}`,
    });
  }

  return issues;
}
