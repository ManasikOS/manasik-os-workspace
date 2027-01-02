import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/data/departure-groups/departure-groups", () => ({ mutate: vi.fn() }));

import { recordScreenPayment } from "./screen-payments";

const BOOKING = "11111111-1111-4111-8111-111111111111";
const GROUP = "22222222-2222-4222-8222-222222222222";
const actor = { id: "u1", name: "Fin" };

function fakeDb(booking: Record<string, unknown>) {
  const inserts: { table: string; row: Record<string, unknown> }[] = [];
  const rpc = vi.fn(async (name: string) =>
    name === "record_departure_booking_payment_atomic"
      ? { data: { payment_id: "p1", outstanding_balance: 900 }, error: null }
      : { data: null, error: null },
  );
  const from = (table: string) => {
    const builder: Record<string, unknown> = {};
    for (const method of ["select", "eq", "in", "limit", "order", "like", "ilike", "update"]) builder[method] = () => builder;
    builder.insert = (row: Record<string, unknown>) => {
      inserts.push({ table, row });
      return builder;
    };
    const settings = { invoice_prefix: "INV", receipt_prefix: "RCT", payment_prefix: "PAY" };
    const row = table === "departure_group_bookings" ? booking : table === "agency_settings" ? settings : null;
    builder.maybeSingle = async () => ({ data: row, error: null });
    builder.single = async () => ({ data: table === "payments" ? { id: "p1" } : row, error: null });
    builder.then = (resolve: (value: unknown) => unknown) => resolve({ data: [], error: null });
    return builder;
  };
  return { db: { from, rpc } as unknown as Parameters<typeof recordScreenPayment>[0], rpc, inserts };
}

const booking = {
  currency: "USD",
  departure_group_id: GROUP,
  agency_id: "a1",
  booking_reference: "UM-BK001",
  booking_status: "CONFIRMED",
  outstanding_balance: 1000,
};
const input = { bookingId: BOOKING, departureGroupId: GROUP, amount: 100 };

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("money taken on the departure and pilgrim screens", () => {
  it("goes through the ledger command when it has a reference", async () => {
    const { db, rpc, inserts } = fakeDb(booking);
    const result = await recordScreenPayment(db, { ...input, referenceNumber: "R-1" }, actor);
    expect(result).toMatchObject({ ok: true, status: "COMPLETED", currency: "USD", bookingReference: "UM-BK001" });
    expect(rpc).toHaveBeenCalledWith("record_departure_booking_payment_atomic", expect.objectContaining({ p_method: "CASH", p_currency: "USD" }));
    const activity = inserts.find((i) => i.table === "departure_group_activity_logs")!.row;
    // The trail's message is shown to roles without finance access.
    expect(activity.message).not.toContain("100");
    expect(activity.after_value).toEqual({ amount: 100, currency: "USD" });
  });

  it("waits for verification without a reference, and leaves the balance alone", async () => {
    const { db, rpc, inserts } = fakeDb(booking);
    const result = await recordScreenPayment(db, input, actor);
    expect(result).toMatchObject({ ok: true, status: "PENDING_VERIFICATION", outstandingBalance: 1000 });
    expect(rpc).not.toHaveBeenCalledWith("record_departure_booking_payment_atomic", expect.anything());
    expect(inserts.find((i) => i.table === "payments")!.row).toMatchObject({ status: "PENDING_VERIFICATION", amount: 100 });
  });

  it.each([
    ["a cancelled booking", { booking_status: "CANCELLED" }],
    ["more than is owed", { outstanding_balance: 50 }],
    ["a booking on another group", { departure_group_id: BOOKING }],
  ])("refuses %s without writing", async (_label, change) => {
    const { db, rpc, inserts } = fakeDb({ ...booking, ...change });
    const result = await recordScreenPayment(db, input, actor);
    expect(result.ok).toBe(false);
    expect(inserts).toEqual([]);
    expect(rpc).not.toHaveBeenCalled();
  });
});
