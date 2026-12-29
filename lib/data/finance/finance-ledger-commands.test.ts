import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const mutate = vi.fn(async () => ({ ok: true }));
vi.mock("@/lib/data/departure-groups/departure-groups", () => ({ mutate: (...args: unknown[]) => mutate(...(args as [])) }));
vi.mock("@/lib/data/settings/settings-repository", () => ({
  getAgencySettings: async () => ({ invoice_prefix: "INV", receipt_prefix: "RCT", payment_prefix: "PAY" }),
}));

import { createCreditNote, payRefund, recordPayment, reversePayment, verifyPayment, type Db } from "./finance-repository";

const actor = { id: "u1", name: "Fin" };
const BOOKING = "b1";

function fakeDb(rpcResults: Record<string, unknown>, existing: unknown = null) {
  const rpc = vi.fn(async (name: string) => (rpcResults[name] ?? { data: null, error: null }) as { data: unknown; error: unknown });
  const writes: string[] = [];
  const from = vi.fn((table: string) => {
    const builder: Record<string, unknown> = {};
    for (const method of ["select", "eq", "in", "limit"]) builder[method] = () => builder;
    builder.insert = () => (writes.push(table), builder);
    builder.update = () => (writes.push(table), builder);
    builder.maybeSingle = async () => ({ data: table === "payments" ? existing : { currency: "LKR", departure_group_id: "g1" }, error: null });
    builder.single = builder.maybeSingle;
    builder.then = (resolve: (value: unknown) => unknown) => resolve({ data: null, error: null });
    return builder;
  });
  return { db: { rpc, from } as unknown as Db, rpc, writes };
}

const input = {
  bookingId: BOOKING,
  departureGroupId: "g1",
  amount: 100,
  paidAt: "2026-01-01T00:00:00.000Z",
  method: "CASH" as const,
  referenceNumber: "REF-1",
  allocations: [],
};

beforeEach(() => mutate.mockClear());

describe("ledger commands", () => {
  it("pays a refund with one database call and no separate writes", async () => {
    const { db, rpc, writes } = fakeDb({ pay_booking_refund_atomic: { data: { ok: true, payment_id: "p", payment_reference: "PAY-1" }, error: null } });
    await expect(payRefund(db, { refundRequestId: "r", method: "CASH" }, actor)).resolves.toEqual({ ok: true, paymentId: "p", paymentReference: "PAY-1" });
    expect(rpc.mock.calls.map((c) => c[0])).toEqual(["pay_booking_refund_atomic"]);
    expect(writes).toEqual([]);
  });

  it("passes on a refusal from verify and reverse without writing", async () => {
    const refusal = { data: { ok: false, error: "Already done." }, error: null };
    const { db, writes } = fakeDb({ verify_booking_payment_atomic: refusal, reverse_booking_payment_atomic: refusal });
    await expect(verifyPayment(db, { paymentId: "p" }, actor)).resolves.toEqual({ ok: false, error: "Already done." });
    await expect(reversePayment(db, { paymentId: "p", reason: "x" }, actor)).resolves.toEqual({ ok: false, error: "Already done." });
    expect(writes).toEqual([]);
    expect(mutate).not.toHaveBeenCalled();
  });

  it("says a repeated reference was not saved", async () => {
    const { db, rpc } = fakeDb({}, { id: "p0", payment_reference: "PAY-0001" });
    const result = await recordPayment(db, input, actor);
    expect(result).toMatchObject({ ok: false, duplicate: true });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("reports the same when the database catches the repeat", async () => {
    const { db } = fakeDb({ record_departure_booking_payment_atomic: { data: null, error: { code: "23505", message: "PAYMENT_REFERENCE_DUPLICATE" } } });
    await expect(recordPayment(db, input, actor)).resolves.toMatchObject({ ok: false, duplicate: true });
  });

  it("rejects instalment amounts above the money received", async () => {
    const { db, rpc } = fakeDb({});
    const result = await recordPayment(db, { ...input, allocations: [{ milestoneId: "m", amount: 101 }] }, actor);
    expect(result.ok).toBe(false);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("still reports a saved payment when a follow-up step fails, and moves the pilgrim schedule", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { db, rpc } = fakeDb({
      record_departure_booking_payment_atomic: { data: { payment_id: "p", outstanding_balance: 0 }, error: null },
      shift_pilgrim_payment_milestones: { data: null, error: { message: "missing" } },
    });
    await expect(recordPayment(db, input, actor)).resolves.toMatchObject({ ok: true, paymentId: "p" });
    expect(rpc).toHaveBeenCalledWith("shift_pilgrim_payment_milestones", { p_booking_id: BOOKING, p_amount: 100, p_actor_name: "Fin" });
    vi.restoreAllMocks();
  });

  it("refuses a credit note on a draft or an already credited invoice", async () => {
    for (const status of ["DRAFT", "VOID"]) {
      const from = () => {
        const builder: Record<string, unknown> = {};
        for (const method of ["select", "eq"]) builder[method] = () => builder;
        builder.maybeSingle = async () => ({ data: { status, amount: 100, credit_note_of: null }, error: null });
        return builder;
      };
      await expect(createCreditNote({ from } as unknown as Db, "i", actor)).resolves.toEqual({ ok: false, error: "Only an issued invoice can be credited." });
    }
    const from = () => {
      const builder: Record<string, unknown> = {};
      for (const method of ["select", "eq"]) builder[method] = () => builder;
      builder.maybeSingle = async () => ({ data: { status: "ISSUED", amount: 100, credit_note_of: null }, error: null });
      builder.then = (resolve: (value: unknown) => unknown) => resolve({ data: [{ amount: 100, status: "ISSUED" }], error: null });
      return builder;
    };
    await expect(createCreditNote({ from } as unknown as Db, "i", actor)).resolves.toEqual({ ok: false, error: "This invoice has already been credited in full." });
  });
});
