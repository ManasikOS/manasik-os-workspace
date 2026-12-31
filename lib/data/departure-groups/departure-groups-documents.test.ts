import { describe, expect, it } from "vitest";

import {
  approvePilgrimVisaInStore,
  recordVisaAiResultInStore,
  updatePilgrimRecordInStore,
  uploadPilgrimVisaInStore,
} from "./departure-groups-documents";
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

describe("visa approval", () => {
  function store() {
    const data = emptyStore();
    data.groups.push({ id: "group-1", return_date: "2027-03-24" } as DepartureGroupRow);
    data.pilgrims.push({
      id: "pilgrim-1",
      departure_group_id: "group-1",
      full_name_snapshot: "Pilgrim A",
      visa_status: "SUBMITTED",
      visa_file_path: null,
    } as DepartureGroupPilgrimRow);
    return data;
  }
  const upload = { id: "pilgrim-1", departureGroupId: "group-1", visaId: "V1" };
  const filePath = `${actor.agencyId}/group-1/pilgrim-1/visa.pdf`;
  const approval = { id: "pilgrim-1", departureGroupId: "group-1", checkedAt: "T1" };

  function uploaded() {
    const data = store();
    uploadPilgrimVisaInStore(data, { ...upload, filePath }, actor);
    return data;
  }
  function check(data: ReturnType<typeof store>, severities: ("INFO" | "CRITICAL")[], path = filePath) {
    recordVisaAiResultInStore(
      data,
      {
        departureGroupId: "group-1",
        pilgrimId: "pilgrim-1",
        filePath: path,
        status: "COMPLETE",
        extracted: {},
        issues: severities.map((severity) => ({ code: "OTHER", severity, message: "m" })),
        error: null,
      },
      "T1",
    );
  }

  it("needs a file", () => {
    expect(uploadPilgrimVisaInStore(store(), upload, actor)).toMatchObject({ ok: false });
  });

  it("does not approve on upload", () => {
    expect(uploaded().pilgrims[0].visa_status).toBe("UNDER_REVIEW");
  });

  it("refuses approval until the AI check of this file completes", () => {
    const data = uploaded();
    expect(approvePilgrimVisaInStore(data, approval, actor)).toMatchObject({ ok: false });
    check(data, [], "some-older-file");
    expect(approvePilgrimVisaInStore(data, approval, actor)).toMatchObject({ ok: false });
    check(data, ["INFO"]);
    expect(approvePilgrimVisaInStore(data, approval, actor)).toMatchObject({ ok: true });
    expect(data.pilgrims[0].visa_status).toBe("APPROVED");
  });

  it("needs a reason to approve over findings", () => {
    const data = uploaded();
    check(data, ["CRITICAL"]);
    expect(approvePilgrimVisaInStore(data, approval, actor)).toMatchObject({ ok: false });
    expect(approvePilgrimVisaInStore(data, { ...approval, note: "Checked by phone" }, actor)).toMatchObject({ ok: true });
  });
});
