import { describe, expect, it } from "vitest";

import { buildReminderQueue, reminderTemplateValues, type ReminderDraft, type ReminderMilestone } from "./reminder-queue";

const draft = (over: Partial<ReminderDraft>): ReminderDraft => ({
  id: "r1",
  milestone_id: "m1",
  offset_days: -3,
  booking_reference: "BK-1",
  primary_contact_name: "Amina",
  milestone_label: "Balance",
  ...over,
});

const milestone = (over: Partial<ReminderMilestone>): ReminderMilestone => ({
  id: "m1",
  amount: 1000,
  paid_amount: 250,
  due_at: "2027-01-12T00:00:00.000Z",
  waived: false,
  booking_status: "CONFIRMED",
  currency: "LKR",
  ...over,
});

describe("buildReminderQueue", () => {
  it("shows one reminder per instalment, the latest step, with what is still owed", () => {
    const queue = buildReminderQueue([draft({}), draft({ id: "r2", offset_days: 3 })], [milestone({})]);
    expect(queue).toHaveLength(1);
    expect(queue[0]).toMatchObject({ id: "r2", offsetDays: 3, amountDue: 750 });
  });

  it.each([
    ["paid", { paid_amount: 1000 }],
    ["waived", { waived: true }],
    ["cancelled", { booking_status: "CANCELLED" }],
  ])("drops a reminder for a %s instalment", (_label, over) => {
    expect(buildReminderQueue([draft({})], [milestone(over)])).toEqual([]);
  });
});

describe("reminderTemplateValues", () => {
  it("fills name, amount, due date and booking reference in that order", () => {
    expect(
      reminderTemplateValues({ contactName: "Amina", amountDue: 75000, currency: "LKR", dueAt: "2027-01-12T00:00:00.000Z", bookingReference: "BK-1" }),
    ).toEqual(["Amina", "LKR 75,000", "12 Jan 2027", "BK-1"]);
  });
});
