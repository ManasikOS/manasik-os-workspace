import "server-only";

import type { FinanceCapabilities } from "@/lib/access/finance-access";
import { loadFinanceReceivables, loadFinanceSupplierPayables } from "@/lib/data/finance/finance-repository";
import { listGroupProfitability, type Db } from "@/lib/data/finance/profitability-repository";
import { computeDepartureFinancialSafety, type DepartureFinancialSafetyResult } from "@/lib/finance/departure-financial-safety";

export interface GroupFinancialSafety {
  /** `null` for a departure that is closed or cancelled. */
  result: DepartureFinancialSafetyResult | null;
  /** Unpaid supplier commitments, earliest due first; undated ones last. */
  supplierDue: { id: string; supplier: string; dueAt: string | null; amount: number; currency: string }[];
}

/** One departure's row of Finance's safety view, computed the same way from the same sources. */
export async function loadGroupFinancialSafety(db: Db, can: FinanceCapabilities, groupId: string): Promise<GroupFinancialSafety> {
  const [groups, receivables, supplierPayables] = await Promise.all([
    listGroupProfitability(db, groupId),
    loadFinanceReceivables(db, can, groupId),
    loadFinanceSupplierPayables(db, can, groupId),
  ]);

  return {
    result: computeDepartureFinancialSafety({ groups, receivables, supplierPayables })[0] ?? null,
    supplierDue: supplierPayables
      .filter((row) => row.outstanding_amount > 0)
      .map((row) => ({
        id: row.commitment_id,
        supplier: row.supplier_name,
        dueAt: row.payment_due_at,
        amount: row.outstanding_amount,
        currency: row.currency,
      }))
      .sort((a, b) => (a.dueAt ?? "9999").localeCompare(b.dueAt ?? "9999")),
  };
}
