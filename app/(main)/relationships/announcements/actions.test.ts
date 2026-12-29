import { beforeEach, describe, expect, it, vi } from "vitest";

const repo = vi.hoisted(() => ({
  getAnnouncement: vi.fn(),
  claimAnnouncementSend: vi.fn(),
  finishAnnouncementSend: vi.fn(),
  snapshotAnnouncementRecipients: vi.fn(),
  listDispatchRecipients: vi.fn(),
  touchAnnouncementSend: vi.fn(),
  markRecipientDelivered: vi.fn(),
  markRecipientDeliveryFailed: vi.fn(),
  getWhatsAppTemplateForAnnouncement: vi.fn(),
  createAnnouncement: vi.fn(),
  cancelAnnouncement: vi.fn(),
  previewAnnouncementReach: vi.fn(),
  UNAVAILABLE_CHANNELS: new Set(["EMAIL", "SMS"]),
}));
const sendTemplate = vi.hoisted(() => vi.fn());
const integration = vi.hoisted(() => ({ value: { phone_number_id: "p", credential_ref: "c", status: "CONNECTED" } as Record<string, string> | null }));

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/headers", () => ({ cookies: async () => ({}) }));
vi.mock("@/lib/supabase/server", () => ({ createClient: () => ({}) }));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => {
    const query = { select: () => query, eq: () => query, maybeSingle: async () => ({ data: integration.value, error: null }) };
    return { from: () => query };
  },
}));
vi.mock("@/lib/dal", () => ({ requireUser: vi.fn() }));
vi.mock("@/lib/data/departure-groups/departure-groups", () => ({ getCurrentStaffRole: async () => ({ role: "ADMIN", name: "Amina" }) }));
vi.mock("@/lib/data/marketing/announcements-repository", () => repo);
vi.mock("@/lib/whatsapp/client", () => ({ sendTemplate, classifyWhatsAppError: () => "UNKNOWN" }));
vi.mock("@/lib/whatsapp/template-params", () => ({ buildTemplateSendComponents: () => [] }));
vi.mock("@/lib/inbox/outbound/test-agency-send-guard", () => ({ testAgencySendRefusal: async () => null }));
vi.mock("@/lib/inbox/outbound/outbound-allowlist", () => ({ outboundRecipientRefusal: () => null }));
vi.mock("@/lib/whatsapp/vault", () => ({ readWhatsAppToken: async () => "token" }));

const { sendAnnouncementAction } = await import("./actions");

const whatsapp = { id: "a1", agency_id: "ag", channel: "WHATSAPP", status: "DRAFT", whatsapp_template_id: "t1" };

beforeEach(() => {
  vi.clearAllMocks();
  integration.value = { phone_number_id: "p", credential_ref: "c", status: "CONNECTED" };
  repo.getAnnouncement.mockResolvedValue(whatsapp);
  repo.claimAnnouncementSend.mockResolvedValue(true);
  repo.getWhatsAppTemplateForAnnouncement.mockResolvedValue({ name: "n", language: "en", status: "APPROVED", components: [] });
  repo.listDispatchRecipients.mockResolvedValue([
    { recipientRowId: "r1", phone: "0771234567" },
    { recipientRowId: "r2", phone: "+971 50 123 4567" },
  ]);
});

describe("sendAnnouncementAction", () => {
  it("leaves the draft alone when a WhatsApp check fails", async () => {
    integration.value = null;
    expect((await sendAnnouncementAction("a1")).ok).toBe(false);
    expect(repo.claimAnnouncementSend).not.toHaveBeenCalled();
    expect(repo.snapshotAnnouncementRecipients).not.toHaveBeenCalled();
  });

  it("does nothing when someone else holds the send", async () => {
    repo.claimAnnouncementSend.mockResolvedValue(false);
    expect((await sendAnnouncementAction("a1")).ok).toBe(false);
    expect(sendTemplate).not.toHaveBeenCalled();
  });

  it("keeps a foreign number's country code", async () => {
    expect(await sendAnnouncementAction("a1")).toMatchObject({ ok: true, sent: 2 });
    expect(sendTemplate.mock.calls.map((call) => call[2])).toEqual(["94771234567", "971501234567"]);
    expect(repo.finishAnnouncementSend).toHaveBeenCalledWith(expect.anything(), "a1", "SENT");
  });

  it("returns the announcement to draft when the send stops part way", async () => {
    repo.markRecipientDelivered.mockRejectedValueOnce(new Error("db down"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect((await sendAnnouncementAction("a1")).ok).toBe(false);
    expect(repo.finishAnnouncementSend).toHaveBeenCalledWith(expect.anything(), "a1", "DRAFT");
  });

  it("refuses email and SMS", async () => {
    repo.getAnnouncement.mockResolvedValue({ ...whatsapp, channel: "SMS" });
    expect((await sendAnnouncementAction("a1")).ok).toBe(false);
    expect(repo.claimAnnouncementSend).not.toHaveBeenCalled();
  });
});
