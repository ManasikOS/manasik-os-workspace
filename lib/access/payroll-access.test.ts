import { describe, expect, it } from "vitest";

import { STAFF_ROLES } from "./departure-groups-access";
import { capabilitiesForPayroll } from "./payroll-access";

describe("capabilitiesForPayroll", () => {
  const rolesWith = (key: "viewModule" | "managePay" | "paySalaries" | "viewOwnEarnings") =>
    STAFF_ROLES.filter((role) => capabilitiesForPayroll(role)[key]);

  it("lets HR prepare pay and Finance pay it, never both", () => {
    expect(rolesWith("managePay")).toEqual(["ADMIN", "HR"]);
    expect(rolesWith("paySalaries")).toEqual(["ADMIN", "FINANCE"]);
    expect(rolesWith("viewModule")).toEqual(["ADMIN", "CEO", "FINANCE", "HR"]);
    expect(rolesWith("viewOwnEarnings")).toEqual(["GUIDE"]);
  });
});
