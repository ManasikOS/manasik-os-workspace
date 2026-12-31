import { describe, expect, it } from "vitest";

import { legTimes, missingFlightFields, stopsLabel } from "./flight-journey";

describe("stopsLabel", () => {
  it("counts one fewer stop than there are segments", () => {
    expect(stopsLabel(0)).toBe("Direct");
    expect(stopsLabel(1)).toBe("Direct");
    expect(stopsLabel(2)).toBe("1 stop · 2 segments");
    expect(stopsLabel(3)).toBe("2 stops · 3 segments");
  });
});

describe("legTimes", () => {
  it("uses the 24-hour clock and marks a later arrival day", () => {
    expect(legTimes("2027-03-04T05:30", "2027-03-04T14:30")).toBe(
      "05:30 → 14:30",
    );
    expect(legTimes("2027-03-04T22:30", "2027-03-05T01:00")).toBe(
      "22:30 → 01:00 +1",
    );
    expect(legTimes("", "")).toBe("— → —");
  });
});

describe("missingFlightFields", () => {
  const filled = {
    airline: "Gulf Air",
    originCode: "CMB",
    originName: "Bandaranaike",
    destinationCode: "JED",
    destinationName: "King Abdulaziz",
    departureAt: "2027-03-04T05:30",
    arrivalAt: "2027-03-04T18:30",
  };

  it("is empty once every required field is filled", () => {
    expect(missingFlightFields(filled, [])).toEqual([]);
  });

  it("names blank and incomplete fields, including new legs", () => {
    expect(
      missingFlightFields({ ...filled, airline: " ", originCode: "CM" }, [
        {
          number: 2,
          airline: "Gulf Air",
          flightNumber: "",
          destinationCode: "JED",
          departureAt: "2027-03-04T16:30",
          arrivalAt: "",
        },
      ]),
    ).toEqual(["Airline", "Origin code", "Leg 2 flight number", "Leg 2 arrival"]);
  });
});
