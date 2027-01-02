import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { capabilitiesFor, STAFF_ROLES } from "@/lib/access/departure-groups-access";

// The behaviour is proved in supabase/tests/database/departure_write_permissions.test.sql, which needs a database.
const sql = readFileSync(join(process.cwd(), "supabase/migrations/20270304090000_departure_write_permissions.sql"), "utf8");

const WRITE_KEYS = [
  "createGroup", "editGroupDetails", "overrideCapacityAndPrice", "addBookings", "cancelBookings", "manageTravellerCustomisations", "approveDiscounts",
  "manageFlights", "manageAccommodation", "manageTransport", "manageRooming", "manageReadiness", "manageDocumentsAndVisa", "recordPayments",
  "cancelOrArchiveGroup", "unlockRoomAssignments", "eraseTravellerData",
] as const;

describe("departure write permissions migration", () => {
  it.each(STAFF_ROLES)("gives %s the same write capabilities as the app", (role) => {
    const line = sql.split("\n").find((row) => row.trim().startsWith(`when '${role}' then`)) ?? "";
    const inSql = [...line.slice(line.indexOf("then")).matchAll(/'([A-Za-z]+)'/g)].map((match) => match[1]).sort();
    const inApp = WRITE_KEYS.filter((key) => capabilitiesFor(role)[key]).sort();
    expect(inSql).toEqual(inApp);
  });
});
