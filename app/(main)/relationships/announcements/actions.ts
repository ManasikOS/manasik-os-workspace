"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";

import {
  createAnnouncement,
  getAnnouncement,
  getWhatsAppTemplateForAnnouncement,
  listDispatchRecipients,
  markRecipientDelivered,
  markRecipientDeliveryFailed,
  previewAnnouncementReach,
  cancelAnnouncement,
  claimAnnouncementSend,
  finishAnnouncementSend,
  snapshotAnnouncementRecipients,
  touchAnnouncementSend,
  UNAVAILABLE_CHANNELS,
  type CreateAnnouncementInput,
} from "@/lib/data/marketing/announcements-repository";
import { getCurrentStaffRole } from "@/lib/data/departure-groups/departure-groups";
import { dialDigits } from "@/lib/data/leads/leads";
import { requireUser } from "@/lib/dal";
import { classifyWhatsAppError, sendTemplate } from "@/lib/whatsapp/client";
import { buildTemplateSendComponents } from "@/lib/whatsapp/template-params";
import { testAgencySendRefusal } from "@/lib/inbox/outbound/test-agency-send-guard";
import { outboundRecipientRefusal } from "@/lib/inbox/outbound/outbound-allowlist";
import { readWhatsAppToken } from "@/lib/whatsapp/vault";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

interface ActionResult {
  ok: boolean;
  error?: string;
}

async function db() {
  return createClient(await cookies());
}

/**
 * Announcements reaches leads/pilgrims the same way Campaigns/Audiences
 * do, so it reuses the same manageSourcesAndAutomation capability rather
 * than inventing RBAC for the "Relationships" nav section — plus
 * Operations, since departure-group announcements are as much theirs as
 * Marketing's.
 */
async function requireCanManage() {
  await requireUser();
  const { role, name } = await getCurrentStaffRole();
  const ok = role === "ADMIN" || role === "CEO" || role === "MARKETING" || role === "OPERATIONS";
  return { ok, name };
}

function revalidateAnnouncements(id?: string) {
  revalidatePath("/relationships/announcements");
  if (id) revalidatePath(`/relationships/announcements/${id}`);
}

export async function createAnnouncementAction(
  input: Omit<CreateAnnouncementInput, "createdByName">,
): Promise<ActionResult & { announcementId?: string }> {
  const { ok, name } = await requireCanManage();
  if (!ok) return { ok: false, error: "Your role cannot create announcements." };
  if (!input.title.trim() || !input.body.trim()) return { ok: false, error: "Give the announcement a title and body." };
  if (input.targetType === "DEPARTURE_GROUP" && !input.departureGroupId) {
    return { ok: false, error: "Choose a departure group." };
  }
  if (input.targetType === "AUDIENCE" && !input.audienceId) {
    return { ok: false, error: "Choose an audience." };
  }
  if (input.channel === "WHATSAPP" && !input.whatsappTemplateId) {
    return { ok: false, error: "Choose an approved WhatsApp template — WhatsApp only allows free text inside a live conversation." };
  }

  if (UNAVAILABLE_CHANNELS.has(input.channel)) {
    return { ok: false, error: "Email and SMS sending is not set up yet." };
  }

  const supabase = await db();
  const created = await createAnnouncement(supabase, { ...input, createdByName: name ?? "Staff" });
  revalidateAnnouncements();
  return { ok: true, announcementId: created.id };
}

export async function previewAnnouncementReachAction(
  announcementId: string,
): Promise<ActionResult & { total?: number; contactable?: number }> {
  await requireUser();
  const supabase = await db();
  const announcement = await getAnnouncement(supabase, announcementId);
  if (!announcement) return { ok: false, error: "Announcement not found." };

  const reach = await previewAnnouncementReach(supabase, announcement);
  return { ok: true, ...reach };
}

/**
 * Everything that can refuse a send is checked first, then the announcement is claimed (DRAFT to SENDING) so it cannot be sent twice. For
 * WHATSAPP an approved template goes to each contactable recipient through the agency's connected number, using the same Cloud API client and
 * Vault-held token as the Inbox. A per-recipient failure is recorded on that row and does not stop the batch. If the send itself stops part
 * way, the announcement returns to DRAFT; recipients already delivered are skipped on the next try.
 */
export async function sendAnnouncementAction(announcementId: string): Promise<ActionResult & { sent?: number; failed?: number }> {
  const { ok } = await requireCanManage();
  if (!ok) return { ok: false, error: "Your role cannot send announcements." };

  const supabase = await db();
  const announcement = await getAnnouncement(supabase, announcementId);
  if (!announcement) return { ok: false, error: "Announcement not found." };
  if (UNAVAILABLE_CHANNELS.has(announcement.channel)) {
    return { ok: false, error: "Email and SMS sending is not set up, so nothing can be sent on this channel." };
  }

  let dispatch: ((recipientPhone: string) => Promise<void>) | null = null;
  if (announcement.channel === "WHATSAPP") {
    const admin = createAdminClient();
    const testAgencyRefusal = await testAgencySendRefusal(admin, announcement.agency_id);
    if (testAgencyRefusal) return { ok: false, error: `Nothing was sent. ${testAgencyRefusal}` };
    const { data: integration, error: integrationError } = await admin
      .from("whatsapp_integrations")
      .select("id, phone_number_id, credential_ref, status")
      .eq("agency_id", announcement.agency_id)
      .maybeSingle();
    if (integrationError || !integration || !integration.phone_number_id || !integration.credential_ref) {
      return { ok: false, error: "WhatsApp is not connected for this agency. Nothing was sent." };
    }
    if (integration.status !== "CONNECTED") return { ok: false, error: "The WhatsApp connection is not active. Nothing was sent." };

    const template = announcement.whatsapp_template_id
      ? await getWhatsAppTemplateForAnnouncement(supabase, announcement.whatsapp_template_id)
      : null;
    if (!template || template.status !== "APPROVED") {
      return { ok: false, error: "The chosen WhatsApp template is not approved. Nothing was sent." };
    }
    const token = await readWhatsAppToken(admin, integration.credential_ref as string);
    if (!token) return { ok: false, error: "The WhatsApp access token could not be read. Nothing was sent." };

    const components = buildTemplateSendComponents(template.components, announcement.whatsapp_template_param);
    dispatch = async (to) => {
      await sendTemplate(integration.phone_number_id as string, token, to, {
        templateName: template.name,
        languageCode: template.language,
        components,
      });
    };
  }

  if (!(await claimAnnouncementSend(supabase, announcementId))) {
    return { ok: false, error: "This announcement is already being sent or has been sent." };
  }

  let sent = 0;
  let failed = 0;
  try {
    await snapshotAnnouncementRecipients(supabase, announcement);
    if (dispatch) {
      for (const recipient of await listDispatchRecipients(supabase, announcementId)) {
        await touchAnnouncementSend(supabase, announcementId);
        const to = recipient.phone ? dialDigits(recipient.phone) : "";
        const refusal = to ? outboundRecipientRefusal(to) : "No phone number on file.";
        if (refusal) {
          await markRecipientDeliveryFailed(supabase, recipient.recipientRowId, refusal);
          failed += 1;
          continue;
        }
        try {
          await dispatch(to);
        } catch (error) {
          const errorClass = classifyWhatsAppError(error);
          const message = error instanceof Error ? error.message : "Unknown WhatsApp send error";
          await markRecipientDeliveryFailed(supabase, recipient.recipientRowId, errorClass === "UNKNOWN" ? message : `${errorClass}: ${message}`);
          failed += 1;
          continue;
        }
        await markRecipientDelivered(supabase, recipient.recipientRowId);
        sent += 1;
      }
    }
    await finishAnnouncementSend(supabase, announcementId, "SENT");
  } catch (error) {
    console.error(`[announcements] sending ${announcementId} stopped:`, error);
    await finishAnnouncementSend(supabase, announcementId, "DRAFT");
    revalidateAnnouncements(announcementId);
    return { ok: false, error: `Sending stopped after ${sent} message(s). Press Send again; people already reached are skipped.` };
  }

  revalidateAnnouncements(announcementId);
  return dispatch ? { ok: true, sent, failed } : { ok: true };
}

export async function cancelAnnouncementAction(announcementId: string): Promise<ActionResult> {
  const { ok } = await requireCanManage();
  if (!ok) return { ok: false, error: "Your role cannot cancel this announcement." };

  const supabase = await db();
  if (!(await cancelAnnouncement(supabase, announcementId))) {
    return { ok: false, error: "This announcement has already started sending and cannot be cancelled." };
  }
  revalidateAnnouncements(announcementId);
  return { ok: true };
}
