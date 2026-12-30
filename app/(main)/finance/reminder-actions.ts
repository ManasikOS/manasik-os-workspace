"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "zod";

import { capabilitiesForFinance } from "@/lib/access/finance-access";
import { requireUser } from "@/lib/dal";
import { getCurrentStaffRole } from "@/lib/data/departure-groups/departure-groups";
import { generatePaymentReminders } from "@/lib/data/finance/finance-repository";
import { sendPaymentReminders, type ReminderSendSummary } from "@/lib/data/finance/reminder-sending";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

const SendSchema = z.object({
  reminderIds: z.array(z.string().uuid()).min(1).max(25),
  templateId: z.string().uuid(),
});

async function reminderSender() {
  const user = await requireUser();
  const { role, name, agencyId } = await getCurrentStaffRole();
  if (!agencyId || !capabilitiesForFinance(role).sendReminders) return null;
  return { agencyId, actor: { id: user.id, name: name ?? "Staff" } };
}

export async function sendRemindersAction(
  input: unknown,
): Promise<{ ok: true; summary: ReminderSendSummary } | { ok: false; error: string }> {
  const sender = await reminderSender();
  if (!sender) return { ok: false, error: "Your role cannot send reminders." };
  const parsed = SendSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Choose a template and up to 25 reminders." };

  try {
    const summary = await sendPaymentReminders({
      db: createClient(await cookies()),
      admin: createAdminClient(),
      ...sender,
      ...parsed.data,
    });
    revalidatePath("/finance", "layout");
    return { ok: true, summary };
  } catch (error) {
    console.error("Sending payment reminders failed:", error instanceof Error ? error.message : error);
    return { ok: false, error: "The reminders could not be sent. Refresh to see which ones went out." };
  }
}

/** The same drafting the scheduled job does, for this agency, on demand. */
export async function draftDueRemindersAction(): Promise<{ ok: true; created: number } | { ok: false; error: string }> {
  if (!(await reminderSender())) return { ok: false, error: "Your role cannot send reminders." };
  try {
    const { created } = await generatePaymentReminders(createClient(await cookies()), new Date().toISOString());
    revalidatePath("/finance", "layout");
    return { ok: true, created };
  } catch (error) {
    console.error("Drafting payment reminders failed:", error instanceof Error ? error.message : error);
    return { ok: false, error: "Could not check for due reminders. Try again." };
  }
}
