import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { fetchRawMatchCandidates, importBankTransactions, type BankTransactionRow, type Db } from "./reconciliation-repository";

/** Records every call on a query and answers each table with its rows. */
function fakeDb(rows: Record<string, unknown[]>) {
  const calls: { table: string; method: string; args: unknown[] }[] = [];
  const from = (table: string) => {
    const builder: Record<string, unknown> = {};
    for (const method of ["select", "eq", "is", "gte", "lte", "order", "range", "update", "upsert"]) {
      builder[method] = (...args: unknown[]) => (calls.push({ table, method, args }), builder);
    }
    builder.then = (resolve: (value: unknown) => unknown) => resolve({ data: rows[table] ?? [], error: null });
    return builder;
  };
  return { db: { from } as unknown as Db, calls };
}

const line = { statementDate: "2026-01-02", description: "Cash deposit", reference: null, amount: 100 };

describe("importBankTransactions", () => {
  it("keeps only the copies of a reference-less line the account does not already hold", async () => {
    const { db, calls } = fakeDb({ bank_transactions: [{ statement_date: "2026-01-02", amount: 100, description: "Cash deposit" }] });
    await importBankTransactions(db, "Main", [line, line], { id: null, name: "Fin" });
    expect((calls.find((c) => c.method === "upsert")!.args[0] as unknown[]).length).toBe(1);
  });

  it("writes nothing when the same statement is pasted again", async () => {
    const { db, calls } = fakeDb({ bank_transactions: [{ statement_date: "2026-01-02", amount: 100, description: "Cash deposit" }] });
    await expect(importBankTransactions(db, "Main", [line], { id: null, name: "Fin" })).resolves.toMatchObject({ imported: 0, skippedDuplicates: 1 });
    expect(calls.some((c) => c.method === "upsert")).toBe(false);
  });
});

describe("fetchRawMatchCandidates", () => {
  const transaction = { amount: 100, statement_date: "2026-01-02", currency: "USD" } as BankTransactionRow;
  const payment = (id: string) => ({ id, payment_reference: id, amount: 100, paid_at: "2026-01-02", departure_group_bookings: null });

  it("skips payments already on a split line and asks only for the bank line's currency", async () => {
    const { db, calls } = fakeDb({ payments: [payment("p1"), payment("p2")], reconciliation_match_lines: [{ target_type: "PAYMENT", target_id: "p1" }] });
    const { candidates } = await fetchRawMatchCandidates(db, transaction);
    expect(candidates.map((c) => c.id)).toEqual(["p2"]);
    expect(calls).toContainEqual({ table: "payments", method: "eq", args: ["currency", "USD"] });
  });
});
