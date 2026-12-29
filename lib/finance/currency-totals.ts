/** Totals per currency. Nothing in Finance converts currencies, so amounts in different ones are never added together. */
export function totalsByCurrency<T>(rows: readonly T[], currency: (row: T) => string | null, amount: (row: T) => number): Record<string, number> {
  const totals: Record<string, number> = {};
  for (const row of rows) {
    const code = currency(row) ?? "LKR";
    totals[code] = (totals[code] ?? 0) + amount(row);
  }
  return totals;
}

export function formatTotals(totals: Record<string, number>, format: (amount: number, currency: string) => string): string {
  const entries = Object.entries(totals);
  return entries.length === 0 ? format(0, "LKR") : entries.map(([currency, amount]) => format(amount, currency)).join(" · ");
}
