import "server-only";

import { recordPayment, type RecordPaymentOutcome } from "@/lib/data/finance/finance-repository";
import type { createClient } from "@/lib/supabase/server";

type Db = ReturnType<typeof createClient>;

/**
 * Money taken on the departure group and pilgrim screens. It is recorded by the same command Finance uses, dated now and applied to
 * the oldest unpaid instalment first. Callers check the role and validate the input.
 */
export async function recordScreenPayment(
  db: Db,
  input: {
    bookingId: string;
    departureGroupId: string;
    amount: number;
    method?: "CASH" | "BANK_TRANSFER" | "CARD" | "CHEQUE" | "ONLINE";
    referenceNumber?: string;
    note?: string;
  },
  actor: { id: string; name: string },
): Promise<RecordPaymentOutcome> {
  try {
    return await recordPayment(
      db,
      {
        bookingId: input.bookingId,
        departureGroupId: input.departureGroupId,
        amount: input.amount,
        paidAt: new Date().toISOString(),
        method: input.method ?? "CASH",
        referenceNumber: input.referenceNumber,
        allocations: [],
        internalNote: input.note,
      },
      actor,
    );
  } catch (error) {
    console.error("[finance] recording a payment failed:", error);
    return { ok: false, error: "Something went wrong. Refresh and check the ledger before trying again." };
  }
}
