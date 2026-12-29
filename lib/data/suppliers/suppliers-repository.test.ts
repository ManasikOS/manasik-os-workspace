import { beforeEach, describe, expect, it, vi } from "vitest";

const groupWrites = vi.hoisted(() => ({
  createGroupTask: vi.fn(),
  markGroupAccommodationConfirmed: vi.fn(),
  markGroupTransportConfirmed: vi.fn(),
  setGroupAccommodationInternalCost: vi.fn(),
  setGroupAccommodationReference: vi.fn(),
  setGroupTransportInternalCost: vi.fn(),
  setGroupTransportReference: vi.fn(),
}));
vi.mock("@/lib/data/departure-groups/departure-groups", () => groupWrites);

import { createCommitment, syncCommitmentForLinkedEntity, type Db } from "./suppliers-repository";
import { isPastDueDate } from "./suppliers";

type Call = { table: string; op: "select" | "insert" | "update"; payload?: Record<string, unknown> };
type Reply = { data?: unknown; error?: { code?: string; message: string } | null };

const calls: Call[] = [];
let reply: (call: Call) => Reply;

/** Every chain method returns the same builder; awaiting it (or `single`/`maybeSingle`) asks `reply`. */
const db = {
  from(table: string) {
    const call: Call = { table, op: "select" };
    const run = async () => {
      calls.push({ ...call });
      return { data: null, error: null, ...reply(call) };
    };
    const builder: Record<string, unknown> = {
      then: (resolve: (value: unknown) => unknown, reject: (cause: unknown) => unknown) => run().then(resolve, reject),
      single: run,
      maybeSingle: run,
    };
    for (const method of ["select", "eq", "neq", "like", "order", "limit"]) builder[method] = () => builder;
    for (const op of ["insert", "update"] as const) {
      builder[op] = (payload: Record<string, unknown>) => {
        call.op = op;
        call.payload = payload;
        return builder;
      };
    }
    return builder;
  },
} as unknown as Db;

const actor = { id: "staff-1", name: "Staff" };
const input = {
  supplierId: "new-supplier",
  departureGroupId: "group-1",
  serviceCategory: "ACCOMMODATION_OTHER",
  serviceLabel: "Hotel",
  linkedEntityType: "ACCOMMODATION" as const,
  linkedEntityId: "hotel-1",
};
const written = (table: string, op: Call["op"]) => calls.filter((c) => c.table === table && c.op === op).map((c) => c.payload);

beforeEach(() => {
  calls.length = 0;
  vi.clearAllMocks();
});

describe("createCommitment", () => {
  const replies = (groupCurrency: string) => (call: Call): Reply => {
    if (call.table === "departure_group_pricing") return { data: { currency: groupCurrency } };
    if (call.table === "supplier_commitments" && call.op === "insert") return { data: { id: "c-new" } };
    if (call.table === "supplier_commitments") return { data: [{ reference_code: "SC-000041" }] };
    return {};
  };

  it("copies the cost to the group only when the currencies match", async () => {
    reply = replies("LKR");
    await createCommitment(db, { ...input, status: "DRAFT", currency: "SAR", amount: 500 }, actor);
    expect(groupWrites.setGroupAccommodationInternalCost).not.toHaveBeenCalled();

    reply = replies("SAR");
    await createCommitment(db, { ...input, status: "DRAFT", currency: "SAR", amount: 500 }, actor);
    expect(groupWrites.setGroupAccommodationInternalCost).toHaveBeenCalledWith({
      id: "hotel-1",
      departureGroupId: "group-1",
      internalCost: 500,
    });
  });

  it("moves on to the next reference code when someone else took it", async () => {
    let inserts = 0;
    const base = replies("SAR");
    reply = (call) =>
      call.table === "supplier_commitments" && call.op === "insert" && inserts++ === 0
        ? { error: { code: "23505", message: "duplicate key" } }
        : base(call);

    const result = await createCommitment(db, { ...input, status: "DRAFT", currency: "SAR" }, actor);

    expect(result).toEqual({ ok: true, id: "c-new" });
    expect(written("supplier_commitments", "insert").map((p) => p?.reference_code)).toEqual(["SC-000042", "SC-000043"]);
  });
});

describe("syncCommitmentForLinkedEntity", () => {
  const existing = (over: Record<string, unknown>) => (call: Call): Reply => {
    if (call.table !== "supplier_commitments") return {};
    if (call.op === "insert") return { data: { id: "c-new" } };
    if (call.op === "update") return {};
    // The lookup of the linked commitment comes first; the reference code lookup after it.
    return calls.filter((c) => c.table === "supplier_commitments").length === 1
      ? {
          data: {
            id: "c-old",
            supplier_id: "old-supplier",
            status: "DRAFT",
            amount_paid: 0,
            evidence_path: null,
            booking_reference: null,
            ...over,
          },
        }
      : { data: [] };
  };

  it("re-points an untouched draft", async () => {
    reply = existing({});
    expect(await syncCommitmentForLinkedEntity(db, input, actor)).toEqual({ ok: true, commitmentId: "c-old" });
    expect(written("supplier_commitments", "update")).toEqual([{ supplier_id: "new-supplier" }]);
  });

  it.each([{ status: "CONFIRMED" }, { amount_paid: 100 }, { booking_reference: "R1" }, { evidence_path: "a.pdf" }])(
    "leaves %o with the old supplier and starts a new draft",
    async (over) => {
      reply = existing(over);
      expect(await syncCommitmentForLinkedEntity(db, input, actor)).toEqual({ ok: true, commitmentId: "c-new" });
      expect(written("supplier_commitments", "update")).toEqual([{ linked_entity_type: null, linked_entity_id: null }]);
      expect(written("supplier_commitments", "insert")[0]).toMatchObject({ supplier_id: "new-supplier", status: "DRAFT" });
    },
  );
});

describe("isPastDueDate", () => {
  it("counts the due day in Colombo as not yet overdue", () => {
    // 20:00 UTC on the 1st is already the 2nd in Colombo.
    expect(isPastDueDate("2026-12-02", "2026-12-01T20:00:00Z")).toBe(false);
    expect(isPastDueDate("2026-12-01", "2026-12-01T20:00:00Z")).toBe(true);
  });
});
