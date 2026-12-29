/**
 * Server-only read/write access for Announcements.
 *
 * Backed by `announcements` / `announcement_recipients` added in
 * `supabase/migrations/20261017090000_announcements.sql`. Targeting reuses
 * Audiences (`lib/data/marketing/audiences-repository.ts`) and departure groups —
 * this file only resolves a target into a recipient list and freezes it.
 *
 * Consent is re-checked here at resolve/send time, live off `leads` /
 * `pilgrims` — never trusted from an audience's own cached size. PORTAL and
 * IN_APP are pull channels (the recipient has to open the app/portal) so
 * they are never blocked by do_not_contact/contactable_channels the way an
 * outbound push (WhatsApp/Email/SMS) is.
 */

import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import { resolveAudienceSubjectIds } from "@/lib/data/marketing/audiences-repository";
import { fetchAllRows } from "@/lib/supabase/fetch-all-rows";
import type {
  AnnouncementChannel,
  AnnouncementRecipientRow,
  AnnouncementRow,
  AnnouncementStatus,
  AnnouncementTargetType,
  AnnouncementWithReach,
} from "@/lib/types/announcements";
import type { ConsentChannel } from "@/lib/types/consent";

/* eslint-disable @typescript-eslint/no-explicit-any */
export type Db = SupabaseClient<any, any, any>;
/* eslint-enable @typescript-eslint/no-explicit-any */

export class AnnouncementPersistenceError extends Error {
  constructor(
    readonly table: string,
    readonly operation: "select" | "insert" | "update" | "delete",
    cause: unknown,
  ) {
    const detail =
      cause && typeof cause === "object" && "message" in cause
        ? String((cause as { message: unknown }).message)
        : String(cause);
    super(`Announcements: ${operation} on ${table} failed — ${detail}`);
    this.name = "AnnouncementPersistenceError";
  }
}

/** Long id lists are split: they do not fit in one request URL. */
const ID_CHUNK = 200;

async function selectByIds<T>(client: Db, table: string, columns: string, ids: string[]): Promise<T[]> {
  const rows: T[] = [];
  for (let i = 0; i < ids.length; i += ID_CHUNK) {
    const { data, error } = await client.from(table).select(columns).in("id", ids.slice(i, i + ID_CHUNK));
    if (error) throw new AnnouncementPersistenceError(table, "select", error);
    rows.push(...((data ?? []) as T[]));
  }
  return rows;
}

/** Channels with no sender behind them: nothing would leave the system. */
export const UNAVAILABLE_CHANNELS: ReadonlySet<AnnouncementChannel> = new Set(["EMAIL", "SMS"]);

const PUSH_CHANNELS: ReadonlySet<AnnouncementChannel> = new Set(["WHATSAPP", "EMAIL", "SMS"]);
const CHANNEL_TO_CONSENT: Partial<Record<AnnouncementChannel, ConsentChannel>> = {
  WHATSAPP: "WHATSAPP",
  EMAIL: "EMAIL",
  SMS: "SMS",
};

export interface CreateAnnouncementInput {
  title: string;
  body: string;
  channel: AnnouncementChannel;
  targetType: AnnouncementTargetType;
  departureGroupId: string | null;
  audienceId: string | null;
  whatsappTemplateId: string | null;
  whatsappTemplateParam: string | null;
  createdByName: string;
}

export async function listAnnouncementsWithReach(client: Db): Promise<AnnouncementWithReach[]> {
  const { data, error } = await client.from("announcements").select("*").order("created_at", { ascending: false });
  if (error) throw new AnnouncementPersistenceError("announcements", "select", error);
  const rows = (data ?? []) as AnnouncementRow[];

  return Promise.all(
    rows.map(async (row) => {
      const targetName = await resolveTargetName(client, row);
      if (row.status !== "SENT") {
        return {
          ...row,
          reach: { targetName, totalRecipients: 0, contactableCount: 0, deliveredCount: 0, failedCount: 0, readCount: 0, acknowledgedCount: 0 },
        };
      }
      const recipients = await listAnnouncementRecipients(client, row.id);
      return {
        ...row,
        reach: {
          targetName,
          totalRecipients: recipients.length,
          contactableCount: recipients.filter((r) => r.contactable).length,
          deliveredCount: recipients.filter((r) => r.delivered_at).length,
          failedCount: recipients.filter((r) => r.delivery_error).length,
          readCount: recipients.filter((r) => r.read_at).length,
          acknowledgedCount: recipients.filter((r) => r.acknowledged_at).length,
        },
      };
    }),
  );
}

export async function getAnnouncement(client: Db, id: string): Promise<AnnouncementRow | null> {
  const { data, error } = await client.from("announcements").select("*").eq("id", id).maybeSingle();
  if (error) throw new AnnouncementPersistenceError("announcements", "select", error);
  return (data as AnnouncementRow) ?? null;
}

async function resolveTargetName(client: Db, row: AnnouncementRow): Promise<string> {
  if (row.target_type === "DEPARTURE_GROUP" && row.departure_group_id) {
    const { data } = await client
      .from("departure_groups")
      .select("group_name")
      .eq("id", row.departure_group_id)
      .maybeSingle();
    return (data as { group_name: string } | null)?.group_name ?? "Unknown group";
  }
  if (row.target_type === "AUDIENCE" && row.audience_id) {
    const { data } = await client.from("audiences").select("name").eq("id", row.audience_id).maybeSingle();
    return (data as { name: string } | null)?.name ?? "Unknown audience";
  }
  return "Unknown target";
}

export async function listAnnouncementRecipients(client: Db, announcementId: string): Promise<AnnouncementRecipientRow[]> {
  const { data, error } = await fetchAllRows((from, to) =>
    client.from("announcement_recipients").select("*").eq("announcement_id", announcementId).order("id").range(from, to),
  );
  if (error) throw new AnnouncementPersistenceError("announcement_recipients", "select", error);
  return data as AnnouncementRecipientRow[];
}

export async function createAnnouncement(client: Db, input: CreateAnnouncementInput): Promise<AnnouncementRow> {
  const { data, error } = await client
    .from("announcements")
    .insert({
      title: input.title,
      body: input.body,
      channel: input.channel,
      target_type: input.targetType,
      departure_group_id: input.targetType === "DEPARTURE_GROUP" ? input.departureGroupId : null,
      audience_id: input.targetType === "AUDIENCE" ? input.audienceId : null,
      whatsapp_template_id: input.channel === "WHATSAPP" ? input.whatsappTemplateId : null,
      whatsapp_template_param: input.channel === "WHATSAPP" ? input.whatsappTemplateParam : null,
      created_by_name: input.createdByName,
    })
    .select("*")
    .single();
  if (error) throw new AnnouncementPersistenceError("announcements", "insert", error);
  return data as AnnouncementRow;
}

interface ResolvedSubject {
  subjectType: "LEAD" | "PILGRIM";
  subjectId: string;
  contactable: boolean;
  exclusionReason: string | null;
}

/**
 * Resolves an announcement's target into the subjects it would reach right
 * now, with consent applied for push channels. Used both for the live
 * preview count on the compose screen and for the frozen snapshot at send.
 */
async function resolveRecipients(client: Db, announcement: AnnouncementRow): Promise<ResolvedSubject[]> {
  const subjects: { subjectType: "LEAD" | "PILGRIM"; subjectId: string }[] = [];

  if (announcement.target_type === "DEPARTURE_GROUP" && announcement.departure_group_id) {
    const groupId = announcement.departure_group_id;
    const { data, error } = await fetchAllRows((from, to) =>
      client.from("departure_group_pilgrims").select("pilgrim_id").eq("departure_group_id", groupId).order("id").range(from, to),
    );
    if (error) throw new AnnouncementPersistenceError("departure_group_pilgrims", "select", error);
    for (const row of data as { pilgrim_id: string | null }[]) {
      if (row.pilgrim_id) subjects.push({ subjectType: "PILGRIM", subjectId: row.pilgrim_id });
    }
  } else if (announcement.target_type === "AUDIENCE" && announcement.audience_id) {
    const resolved = await resolveAudienceSubjectIds(client, announcement.audience_id);
    for (const subjectId of resolved.subjectIds) {
      subjects.push({ subjectType: resolved.subjectType, subjectId });
    }
  }

  if (subjects.length === 0) return [];
  const unique = [...new Map(subjects.map((s) => [s.subjectId, s])).values()];

  const leadIds = subjects.filter((s) => s.subjectType === "LEAD").map((s) => s.subjectId);
  const pilgrimIds = subjects.filter((s) => s.subjectType === "PILGRIM").map((s) => s.subjectId);

  const consentById = new Map<string, { doNotContact: boolean; channels: ConsentChannel[] }>();
  type ConsentRow = { id: string; do_not_contact: boolean; contactable_channels: ConsentChannel[] | null };
  for (const [table, ids] of [["leads", leadIds], ["pilgrims", pilgrimIds]] as const) {
    for (const row of await selectByIds<ConsentRow>(client, table, "id, do_not_contact, contactable_channels", ids)) {
      consentById.set(row.id, { doNotContact: row.do_not_contact, channels: row.contactable_channels ?? [] });
    }
  }

  const requiredChannel = CHANNEL_TO_CONSENT[announcement.channel];
  const isPush = PUSH_CHANNELS.has(announcement.channel);

  return unique.map((s) => {
    const consent = consentById.get(s.subjectId);
    if (!isPush || !consent) {
      return { ...s, contactable: true, exclusionReason: null };
    }
    if (consent.doNotContact) {
      return { ...s, contactable: false, exclusionReason: "Marked do-not-contact" };
    }
    if (requiredChannel && !consent.channels.includes(requiredChannel)) {
      return { ...s, contactable: false, exclusionReason: `Not opted in for ${requiredChannel}` };
    }
    return { ...s, contactable: true, exclusionReason: null };
  });
}

/** Live preview — does not persist anything. */
export async function previewAnnouncementReach(
  client: Db,
  announcement: AnnouncementRow,
): Promise<{ total: number; contactable: number }> {
  const resolved = await resolveRecipients(client, announcement);
  return { total: resolved.length, contactable: resolved.filter((r) => r.contactable).length };
}

/** A claim older than this is treated as abandoned (the request that took it died). The dispatch loop refreshes it per recipient. */
export const SEND_CLAIM_TTL_MS = 10 * 60_000;

/** Atomically moves DRAFT (or an abandoned SENDING) to SENDING. False means someone else is sending it, or it is already done. */
export async function claimAnnouncementSend(client: Db, id: string): Promise<boolean> {
  const stale = new Date(Date.now() - SEND_CLAIM_TTL_MS).toISOString();
  const { data, error } = await client
    .from("announcements")
    .update({ status: "SENDING", updated_at: new Date().toISOString() })
    .eq("id", id)
    .or(`status.eq.DRAFT,and(status.eq.SENDING,updated_at.lt.${stale})`)
    .select("id");
  if (error) throw new AnnouncementPersistenceError("announcements", "update", error);
  return (data ?? []).length > 0;
}

export async function touchAnnouncementSend(client: Db, id: string): Promise<void> {
  const { error } = await client.from("announcements").update({ updated_at: new Date().toISOString() }).eq("id", id).eq("status", "SENDING");
  if (error) throw new AnnouncementPersistenceError("announcements", "update", error);
}

/** Ends a claimed send: SENT once attempted, or back to DRAFT so it can be tried again. */
export async function finishAnnouncementSend(client: Db, id: string, status: "SENT" | "DRAFT"): Promise<void> {
  const now = new Date().toISOString();
  const { error } = await client
    .from("announcements")
    .update({ status, sent_at: status === "SENT" ? now : null, updated_at: now })
    .eq("id", id)
    .eq("status", "SENDING");
  if (error) throw new AnnouncementPersistenceError("announcements", "update", error);
}

/**
 * Freezes the recipient snapshot into announcement_recipients. Safe to repeat after a failed send. For WHATSAPP, `delivered_at` is not
 * written here (so a retry cannot reset it): the Server Action sets it per recipient on real delivery. PORTAL and IN_APP are read by the
 * recipient, so they are available as soon as the snapshot exists. EMAIL and SMS have no sender and are refused before this.
 */
export async function snapshotAnnouncementRecipients(client: Db, announcement: AnnouncementRow): Promise<void> {
  const resolved = await resolveRecipients(client, announcement);
  if (resolved.length === 0) return;
  const isWhatsApp = announcement.channel === "WHATSAPP";
  const now = new Date().toISOString();
  const { error } = await client.from("announcement_recipients").upsert(
    resolved.map((r) => ({
      announcement_id: announcement.id,
      subject_type: r.subjectType,
      subject_id: r.subjectId,
      contactable: r.contactable,
      exclusion_reason: r.exclusionReason,
      ...(isWhatsApp ? {} : { delivered_at: r.contactable ? now : null }),
    })),
    { onConflict: "announcement_id,subject_id" },
  );
  if (error) throw new AnnouncementPersistenceError("announcement_recipients", "insert", error);
}

export interface DispatchRecipient {
  recipientRowId: string;
  subjectType: "LEAD" | "PILGRIM";
  subjectId: string;
  phone: string | null;
}

/**
 * The contactable, not-yet-delivered recipients for one announcement, with
 * their phone number resolved — the list the WhatsApp dispatch loop in the
 * Server Action actually sends to.
 */
export async function listDispatchRecipients(client: Db, announcementId: string): Promise<DispatchRecipient[]> {
  const { data, error } = await fetchAllRows((from, to) =>
    client
      .from("announcement_recipients")
      .select("id, subject_type, subject_id")
      .eq("announcement_id", announcementId)
      .eq("contactable", true)
      .is("delivered_at", null)
      .order("id")
      .range(from, to),
  );
  if (error) throw new AnnouncementPersistenceError("announcement_recipients", "select", error);

  const rows = data as { id: string; subject_type: "LEAD" | "PILGRIM"; subject_id: string }[];
  if (rows.length === 0) return [];

  const leadIds = rows.filter((r) => r.subject_type === "LEAD").map((r) => r.subject_id);
  const pilgrimIds = rows.filter((r) => r.subject_type === "PILGRIM").map((r) => r.subject_id);
  const phoneById = new Map<string, string>();

  for (const l of await selectByIds<{ id: string; mobile: string }>(client, "leads", "id, mobile", leadIds)) phoneById.set(l.id, l.mobile);
  for (const p of await selectByIds<{ id: string; whatsapp_number: string }>(client, "pilgrims", "id, whatsapp_number", pilgrimIds)) {
    phoneById.set(p.id, p.whatsapp_number);
  }

  return rows.map((r) => ({
    recipientRowId: r.id,
    subjectType: r.subject_type,
    subjectId: r.subject_id,
    phone: phoneById.get(r.subject_id) ?? null,
  }));
}

export async function markRecipientDelivered(client: Db, recipientRowId: string): Promise<void> {
  const { error } = await client
    .from("announcement_recipients")
    .update({ delivered_at: new Date().toISOString(), delivery_error: null })
    .eq("id", recipientRowId);
  if (error) throw new AnnouncementPersistenceError("announcement_recipients", "update", error);
}

export async function markRecipientDeliveryFailed(client: Db, recipientRowId: string, message: string): Promise<void> {
  const { error } = await client
    .from("announcement_recipients")
    .update({ delivery_error: message.slice(0, 500) })
    .eq("id", recipientRowId);
  if (error) throw new AnnouncementPersistenceError("announcement_recipients", "update", error);
}

export async function getWhatsAppTemplateForAnnouncement(
  client: Db,
  templateId: string,
): Promise<{ id: string; name: string; language: string; status: string; components: unknown } | null> {
  const { data, error } = await client
    .from("whatsapp_templates")
    .select("id, name, language, status, components")
    .eq("id", templateId)
    .maybeSingle();
  if (error) throw new AnnouncementPersistenceError("whatsapp_templates", "select", error);
  return data ?? null;
}

/** Only an announcement that has not started sending can be cancelled. */
export async function cancelAnnouncement(client: Db, id: string): Promise<boolean> {
  const status: AnnouncementStatus = "CANCELLED";
  const { data, error } = await client
    .from("announcements")
    .update({ status, updated_at: new Date().toISOString() })
    .eq("id", id)
    .in("status", ["DRAFT", "SCHEDULED"])
    .select("id");
  if (error) throw new AnnouncementPersistenceError("announcements", "update", error);
  return (data ?? []).length > 0;
}

export async function scheduleAnnouncement(client: Db, id: string, scheduledAt: string): Promise<void> {
  const { error } = await client
    .from("announcements")
    .update({ status: "SCHEDULED", scheduled_at: scheduledAt, updated_at: new Date().toISOString() })
    .eq("id", id);
  if (error) throw new AnnouncementPersistenceError("announcements", "update", error);
}
