/**
 * Splits a received amount over the instalments staff ticked, in schedule order, never giving one more than it still owes or more than
 * the money in hand. Works in cents. An instalment the money does not reach is left out.
 */
export function capAllocations(
  milestones: readonly { id: string; sequence: number; amount: number; paid_amount: number }[],
  received: number,
): { milestoneId: string; amount: number }[] {
  let left = Math.round(received * 100);
  const out: { milestoneId: string; amount: number }[] = [];
  for (const m of [...milestones].sort((a, b) => a.sequence - b.sequence)) {
    const due = Math.round(m.amount * 100) - Math.round(m.paid_amount * 100);
    const applied = Math.min(due, left);
    if (applied <= 0) continue;
    out.push({ milestoneId: m.id, amount: applied / 100 });
    left -= applied;
  }
  return out;
}
