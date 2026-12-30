/**
 * The approval queue over `payment_reminders`: which drafts are still worth
 * sending, and the values a WhatsApp template is filled with. Pure — shared by
 * the Reminders tab's preview and the server that sends.
 */

export interface ReminderDraft {
  id: string;
  milestone_id: string;
  offset_days: number;
  booking_reference: string;
  primary_contact_name: string;
  milestone_label: string;
}

export interface ReminderMilestone {
  id: string;
  amount: number;
  paid_amount: number;
  due_at: string | null;
  waived: boolean;
  booking_status: string;
  currency: string;
}

export interface ReminderQueueItem {
  id: string;
  bookingReference: string;
  contactName: string;
  milestoneLabel: string;
  amountDue: number;
  currency: string;
  dueAt: string | null;
  offsetDays: number;
}

/** Template variables {{1}}–{{4}}, in this order. */
export const REMINDER_VARIABLES = ["customer name", "amount due", "due date", "booking reference"] as const;

export function isMilestoneStillOwed(m: Pick<ReminderMilestone, "amount" | "paid_amount" | "waived" | "booking_status">): boolean {
  return !m.waived && m.booking_status !== "CANCELLED" && Number(m.paid_amount) < Number(m.amount);
}

export function reminderTemplateValues(item: {
  contactName: string;
  amountDue: number;
  currency: string;
  dueAt: string | null;
  bookingReference: string;
}): string[] {
  const amount = `${item.currency} ${item.amountDue.toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
  const due = item.dueAt
    ? new Date(item.dueAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })
    : "not set";
  return [item.contactName, amount, due, item.bookingReference];
}

/** One item per instalment still owed, using its latest cadence step. Most overdue first. */
export function buildReminderQueue(drafts: readonly ReminderDraft[], milestones: readonly ReminderMilestone[]): ReminderQueueItem[] {
  const owed = new Map(milestones.filter(isMilestoneStillOwed).map((m) => [m.id, m]));
  const latest = new Map<string, ReminderDraft>();
  for (const draft of drafts) {
    const current = latest.get(draft.milestone_id);
    if (!current || draft.offset_days > current.offset_days) latest.set(draft.milestone_id, draft);
  }

  return [...latest.values()]
    .flatMap((draft) => {
      const milestone = owed.get(draft.milestone_id);
      if (!milestone) return [];
      return [{
        id: draft.id,
        bookingReference: draft.booking_reference,
        contactName: draft.primary_contact_name,
        milestoneLabel: draft.milestone_label,
        amountDue: Number(milestone.amount) - Number(milestone.paid_amount),
        currency: milestone.currency,
        dueAt: milestone.due_at,
        offsetDays: draft.offset_days,
      }];
    })
    .sort((a, b) => (a.dueAt ?? "").localeCompare(b.dueAt ?? ""));
}
