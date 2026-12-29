import { describe, expect, it } from "vitest";

import { buildCollectionsByMethod, buildReceivablesAging } from "./reports-finance";
import { buildGroupProfitabilityRows } from "./reports-groups";
import { supplierOutstandingByCurrency } from "./reports-suppliers";

const group = (overrides: Record<string, unknown>) =>
  ({ departure_group_id: "g1", group_status: "PLANNING", currency: "LKR", expected_revenue: 1000, supplier_cost_mixed_currency: 0, ...overrides }) as never;

describe("report totals keep currencies apart", () => {
  it("by payment method", () => {
    const rows = buildCollectionsByMethod([
      { method: "CASH", currency: "LKR", amount: 10 },
      { method: "CASH", currency: "USD", amount: 5 },
    ] as never);
    expect(rows.map((r) => [r.currency, r.collected])).toEqual([["LKR", 10], ["USD", 5]]);
  });

  it("in receivables ageing", () => {
    const rows = buildReceivablesAging(
      [
        { departure_group_id: "g1", due_at: null, outstanding_amount: 10 },
        { departure_group_id: "g2", due_at: null, outstanding_amount: 5 },
      ] as never,
      "2026-01-01T00:00:00.000Z",
      [group({}), group({ departure_group_id: "g2", currency: "USD" })],
    );
    expect(rows.find((r) => r.milestoneCount === 2)?.amountByCurrency).toEqual({ LKR: 10, USD: 5 });
  });

  it("gives no margin when a cost is in another currency", () => {
    expect(buildGroupProfitabilityRows([group({ supplier_cost_by_currency: { SAR: 200 } })])[0].marginPercent).toBeNull();
    expect(buildGroupProfitabilityRows([group({ supplier_cost_by_currency: { LKR: 200 } })])[0].marginPercent).toBe(80);
  });

  it("totals what suppliers are still owed", () => {
    expect(supplierOutstandingByCurrency([group({ supplier_outstanding_by_currency: { SAR: 40 } }), group({})])).toEqual({ SAR: 40 });
  });
});
