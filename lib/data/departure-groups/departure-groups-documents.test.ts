import { describe, expect, it } from "vitest";

import { updatePilgrimRecordInStore } from "./departure-groups-documents";
import { emptyStore } from "./departure-groups-repository";
import type {
  DepartureGroupPilgrimRow,
  DepartureGroupRow,
  GroupActor,
} from "@/lib/types/departure-groups";

const actor: GroupActor = { id: "staff-1", name: "Test Staff", agencyId: "agency-1" };

function save(passportExpiry: string) {
  const data = emptyStore();
  data.groups.push({
    id: "group-1",
    departure_date: "2027-03-10",
    return_date: "2027-03-24",
  } as DepartureGroupRow);
  data.pilgrims.push({
    id: "pilgrim-1",
    departure_group_id: "group-1",
    full_name_snapshot: "Pilgrim A",
    passport_expiry: null,
  } as DepartureGroupPilgrimRow);

  return updatePilgrimRecordInStore(
    data,
    { id: "pilgrim-1", departureGroupId: "group-1", passportExpiry },
    actor,
  );
}

describe("updatePilgrimRecordInStore passport expiry", () => {
  it.each(["2027-03-09", "2027-03-12", "2027-03-24"])(
    "refuses %s, which does not outlast the return date",
    (expiry) => {
      expect(save(expiry)).toMatchObject({ ok: false });
    },
  );

  it("accepts an expiry after the return date", () => {
    expect(save("2027-03-25")).toMatchObject({ ok: true });
  });
});
