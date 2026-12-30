/**
 * Sends the reminders a staff member approved, over WhatsApp. Nothing here runs
 * on a timer: the scheduled job only drafts.
 *
 * Each row is claimed (marked SENT) before the send and put back if the send
 * fails, so two people approving the same list cannot message a customer twice.
 */

import "server-only";

import { dialingCodeForCountry, mobileToWaId } from "@/lib/agent/whatsapp/phone";
import { loadProtectionContext } from "@/lib/data/inbox/inbox-risk-repository";
import { insertMessage, type Db } from "@/lib/data/whatsapp/whatsapp-repository";
import { isMilestoneStillOwed, reminderTemplateValues } from "@/lib/finance/reminder-queue";
import { evaluateProtection, refusalMessage } from "@/lib/inbox/risk/protection-gate";
import { sendApprovedTemplate } from "@/lib/whatsapp/send-template-message";

export interface ReminderSendSummary {
  sent: number;
  skipped: number;
  failed: { bookingReference: string; error: string }[];
}

interface ReminderRow {
  id: string;
  milestone_id: string;
  offset_days: number;
  status: string;
  booking_payment_milestones: { amount: number; paid_amount: number; due_at: string | null; waived: boolean } | null;
  departure_group_bookings: {
    booking_reference: string;
    booking_status: string;
    primary_contact_name: string;
    primary_contact_phone: string;
    currency: string;
    lead_id: string | null;
  } | null;
}

export async function sendPaymentReminders(input: {
  /** The staff member's client: row-level security keeps this to their agency. */
  db: Db;
  /** Service-role client, for the WhatsApp connection and the Inbox record. */
  admin: Db;
  agencyId: string;
  actor: { id: string; name: string };
  reminderIds: string[];
  templateId: string;
}): Promise<ReminderSendSummary> {
  const { db, admin, agencyId, actor, templateId } = input;
  const summary: ReminderSendSummary = { sent: 0, skipped: 0, failed: [] };

  const { data: agency, error: agencyError } = await db
    .from("agency_settings")
    .select("default_country")
    .eq("agency_id", agencyId)
    .maybeSingle();
  if (agencyError) throw new Error(`Could not read agency settings: ${agencyError.message}`);
  const dialingCode = dialingCodeForCountry((agency?.default_country as string | undefined) ?? "LK");

  const { data, error } = await db
    .from("payment_reminders")
    .select(
      `id, milestone_id, offset_days, status,
       booking_payment_milestones:milestone_id ( amount, paid_amount, due_at, waived ),
       departure_group_bookings:booking_id ( booking_reference, booking_status, primary_contact_name, primary_contact_phone, currency, lead_id )`,
    )
    .in("id", input.reminderIds);
  if (error) throw new Error(`Could not read the reminders: ${error.message}`);

  const skip = async (id: string, reason: string) => {
    const { error: skipError } = await db
      .from("payment_reminders")
      .update({ status: "SKIPPED", skip_reason: reason })
      .eq("id", id)
      .in("status", ["DRAFT", "APPROVED"]);
    if (skipError) throw new Error(`Could not skip a reminder: ${skipError.message}`);
    summary.skipped += 1;
  };

  for (const row of (data ?? []) as unknown as ReminderRow[]) {
    const booking = row.departure_group_bookings;
    const milestone = row.booking_payment_milestones;
    if (!booking || !milestone || !["DRAFT", "APPROVED"].includes(row.status)) {
      summary.skipped += 1;
      continue;
    }
    if (!isMilestoneStillOwed({ ...milestone, booking_status: booking.booking_status })) {
      await skip(row.id, "NOTHING_OWED");
      continue;
    }
    const fail = (message: string) => summary.failed.push({ bookingReference: booking.booking_reference, error: message });

    if (booking.lead_id) {
      const { data: lead, error: leadError } = await admin
        .from("leads")
        .select("do_not_contact, consent_status")
        .eq("id", booking.lead_id)
        .eq("agency_id", agencyId)
        .maybeSingle();
      // Unknown is not permission.
      if (leadError) {
        fail("Could not check whether this customer accepts messages.");
        continue;
      }
      if (lead?.do_not_contact || lead?.consent_status === "OPTED_OUT") {
        await skip(row.id, "CUSTOMER_OPTED_OUT");
        continue;
      }
    }

    const to = mobileToWaId(booking.primary_contact_phone, dialingCode);
    if (!to) {
      fail("No phone number on the booking.");
      continue;
    }

    const { data: claimed, error: claimError } = await db
      .from("payment_reminders")
      .update({ status: "SENT", channel: "WHATSAPP" })
      .eq("id", row.id)
      .eq("status", row.status)
      .select("id");
    if (claimError) throw new Error(`Could not claim a reminder: ${claimError.message}`);
    if (!claimed?.length) {
      summary.skipped += 1;
      continue;
    }

    const { data: conversation, error: conversationError } = await admin
      .from("conversations")
      .select("id")
      .eq("agency_id", agencyId)
      .eq("channel", "WHATSAPP")
      .eq("external_conversation_id", to)
      .maybeSingle();

    const sent = conversationError
      ? { ok: false as const, error: "Could not look up this customer's chat." }
      : await sendApprovedTemplate({
          db: admin,
          agencyId,
          to,
          templateId,
          values: reminderTemplateValues({
            contactName: booking.primary_contact_name,
            amountDue: Number(milestone.amount) - Number(milestone.paid_amount),
            currency: booking.currency,
            dueAt: milestone.due_at,
            bookingReference: booking.booking_reference,
          }),
          // An existing chat may have an open review; the template passes the same gate as a typed reply.
          ...(conversation ? { checkRenderedText: protectionGate(db, agencyId, conversation.id as string) } : {}),
        });

    if (!sent.ok) {
      const { error: revertError } = await db.from("payment_reminders").update({ status: row.status }).eq("id", row.id);
      if (revertError) console.error("Could not return an unsent reminder to the queue:", revertError.message);
      fail(sent.error);
      continue;
    }

    summary.sent += 1;
    const now = new Date().toISOString();
    const { error: recordError } = await db
      .from("payment_reminders")
      .update({ sent_at: now, message: sent.renderedText, approved_by: actor.id, approved_at: now })
      .eq("id", row.id);
    // The message is already out: a failed note must not be reported as a failed send.
    if (recordError) console.error("Could not record a sent reminder:", recordError.message);

    const { error: supersedeError } = await db
      .from("payment_reminders")
      .update({ status: "SKIPPED", skip_reason: "SUPERSEDED" })
      .eq("milestone_id", row.milestone_id)
      .lt("offset_days", row.offset_days)
      .in("status", ["DRAFT", "APPROVED"]);
    if (supersedeError) console.error("Could not clear older reminders:", supersedeError.message);

    if (conversation) {
      try {
        await insertMessage(admin, {
          agencyId,
          conversationId: conversation.id as string,
          externalMessageId: sent.externalMessageId,
          role: "assistant",
          actorKind: "STAFF",
          actorId: actor.id,
          actorName: actor.name,
          content: sent.renderedText,
          messageType: "TEMPLATE",
          deliveryStatus: "SENT",
          metadata: { source: "payment_reminder", template_id: sent.template.id, body_parameters: sent.bodyParameters },
        });
        await admin.from("conversations").update({ last_outbound_at: now }).eq("id", conversation.id).eq("agency_id", agencyId);
      } catch (cause) {
        console.error("Could not add the reminder to the chat:", cause instanceof Error ? cause.message : cause);
      }
    }
  }

  return summary;
}

function protectionGate(db: Db, agencyId: string, conversationId: string) {
  return async (renderedText: string): Promise<string | null> => {
    try {
      const protection = await loadProtectionContext(db, agencyId, conversationId);
      const decision = evaluateProtection({
        text: renderedText,
        audience: "STAFF_SEND",
        openReviews: protection.openReviews,
        approvedAccountDigits: protection.approvedAccountDigits,
      });
      return decision.allowed ? null : refusalMessage(decision);
    } catch {
      return "Could not check whether a review is open on this chat.";
    }
  };
}
