import { describe, expect, it } from "vitest";

import type { DepartureGroupTransport } from "../../types";
import {
  autoRouteLabel,
  contactsSummary,
  costSummary,
  generateTransportReference,
  routeLabelOf,
  supplierSummary,
  toFormValues,
  vehicleSummary,
} from "./transport-form";

const blank = toFormValues(null);
const saved = (fields: Partial<DepartureGroupTransport>) =>
  toFormValues(fields as DepartureGroupTransport);

describe("route label", () => {
  it("is generated once both ends are known", () => {
    expect(autoRouteLabel("Jeddah Airport", "")).toBe("");
    expect(autoRouteLabel(" Jeddah Airport ", "Makkah")).toBe(
      "Jeddah Airport → Makkah",
    );
  });

  it("follows the route when the saved label was the generated one", () => {
    const values = saved({
      origin: "Jeddah",
      destination: "Makkah",
      routeLabel: "Jeddah → Makkah",
    });
    expect(routeLabelOf({ ...values, destination: "Madinah" })).toBe(
      "Jeddah → Madinah",
    );
  });

  it("keeps a customised label when the route changes", () => {
    const values = saved({
      origin: "Jeddah",
      destination: "Makkah",
      routeLabel: "Arrival transfer",
    });
    expect(routeLabelOf({ ...values, origin: "Taif" })).toBe(
      "Arrival transfer",
    );
  });
});

describe("booking reference", () => {
  it("is filled in for a route without one, and never replaces a saved one", () => {
    const fresh = generateTransportReference();
    expect(fresh).toMatch(/^TRN-[A-Z0-9]{6}$/);
    expect(toFormValues(null, fresh).bookingReference).toBe(fresh);
    expect(
      toFormValues(
        { bookingReference: "BUS-7" } as DepartureGroupTransport,
        fresh,
      ).bookingReference,
    ).toBe("BUS-7");
  });
});

describe("collapsed summaries", () => {
  it("describes an untouched route", () => {
    expect(vehicleSummary(blank)).toBe("Coach");
    expect(supplierSummary(blank)).toBe(
      "No supplier assigned · Not Requested",
    );
    expect(contactsSummary(blank)).toBe("No contacts assigned");
    expect(costSummary(blank, true)).toBe("No cost or notes added");
    expect(costSummary(blank, false)).toBe("No notes added");
  });

  it("shows seats, and says when there are too many passengers", () => {
    const values = { ...blank, passengerCount: "42", vehicleCapacity: "49" };
    expect(vehicleSummary(values)).toBe("Coach · 42 of 49 seats allocated");
    expect(vehicleSummary({ ...values, passengerCount: "52" })).toBe(
      "Coach · 52 of 49 seats allocated · 3 over capacity",
    );
  });

  it("names whoever is assigned", () => {
    expect(contactsSummary({ ...blank, driverName: "Saleem" })).toBe(
      "Driver: Saleem · Coordinator not assigned",
    );
  });

  it("never shows the cost to a role that may not see it", () => {
    const values = { ...blank, internalCost: "1250", notes: "Gate 3" };
    expect(costSummary(values, true)).toBe("LKR 1,250 · Notes added");
    expect(costSummary(values, false)).toBe("Notes added");
  });
});
