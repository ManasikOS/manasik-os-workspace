"use client";

import { useTranslations } from "next-intl";
import { useLeadText } from "../use-lead-text";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { InputGroup, InputGroupTextarea } from "@/components/ui/input-group";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { toast } from "@/components/ui/toast";
import { ToneBadge } from "@/components/ui/tone-badge";
import { TONE_BAR, TONE_STAT_CARD, TONE_TEXT } from "@/lib/ui/tone";
import { cn } from "@/lib/utils";
import {
  AlertCircle,
  Ban,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  FileText,
  MapPin,
  MessageSquare,
  PackageCheck,
  Plus,
  PhoneCall,
  Search,
  TrendingUp,
  UserCheck,
  Users,
} from "lucide-react";
import React, { useId, useState } from "react";

import type { AvailableGroupOption } from "../actions";
import { PendingActionButton } from "@/components/shared/pending-action-button";
import { updateLeadConsentAction } from "../actions";
import { setLeadCampaignAction } from "@/app/(main)/campaigns/actions";
import ConsentCard from "@/components/shared/consent-card";
import { useProgressRouter as useRouter } from "@/hooks/use-progress-router";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useLeads } from "../leads-store";
import type { LeadListItem, LeadStage } from "../types";
import {
  CONTACT_CHANNEL_LABELS,
  FOLLOW_UP_TYPE_LABELS,
  LOST_REASON_LABELS,
  ROOM_PREFERENCE_LABELS,
  SOURCE_LABELS,
  STAGE_LABELS,
  ACTIVE_STAGE_ORDER,
  STAGE_TONES,
  TEMPERATURE_LABELS,
  TEMPERATURE_TONES,
  formatExactLKR,
  whatsappLink,
} from "../utils";
import { dialDigits } from "@/lib/data/leads/leads";
import ConvertToBookingDialog from "./convert-to-booking-dialog";
import ManasikDecision from "./copilot/manasik-decision";
import { QUOTE_STATUS_LABEL, QUOTE_STATUS_TONE } from "./copilot/offer-parts";
import FindAvailableGroupsSheet from "./find-available-groups-sheet";
import SendQuoteSheet from "./send-quote-sheet";
import SetFollowUpDialog from "./set-follow-up-dialog";
import { JourneyBadge } from "../leads-table/leads-columns";

import { ActorChip } from "@/components/ui/copilot-mark";
import { UI_ICON, UI_ROW, UI_STACK, UI_TEXT } from "@/design-tokens";
interface LeadDrawerProps {
  /** `null` closes the drawer; the sheet is mounted once by the list page. */
  lead: LeadListItem | null;
  onClose: () => void;
  onChangeStage: (lead: LeadListItem, stage: LeadStage) => void;
  onAssign: (lead: LeadListItem, staffId: string) => void;
  onLogContact: (lead: LeadListItem) => void;
  onMarkLost: (lead: LeadListItem) => void;
}

/** Copy button that confirms in place rather than through a toast storm. */
function CopyButton({ value, label }: { value: string; label: string }) {
  const t = useTranslations("leads.drawer");
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      toast.add({
        title: t("copyFailed"),
        description: t("clipboardBlocked"),
      });
    }
  };

  return (
    <Button
      variant="ghost"
      size="icon-xs"
      onClick={copy}
      aria-label={label}
      title={copied ? t("copied") : label}
    >
      {copied ? (
        <Check className={cn("size-3.5", TONE_TEXT.success)} />
      ) : (
        <Copy className={UI_ICON.smMuted} />
      )}
    </Button>
  );
}

/** Flat, divider-led section: one heading style for the whole drawer. */
function DrawerSection({
  title,
  description,
  action,
  children,
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  const headingId = useId();
  return (
    <section
      aria-labelledby={headingId}
      className={`${UI_STACK.card} border-t border-border/60 pt-6`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3
            id={headingId}
            className={`${UI_TEXT.emphasis} tracking-tight`}
          >
            {title}
          </h3>
          {description && (
            <p className={`${UI_TEXT.meta} mt-0.5`}>
              {description}
            </p>
          )}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

/** Tinted status block — the only boxed element in the drawer. */
function Callout({
  tone = "neutral",
  title,
  children,
}: {
  tone?: "neutral" | "danger" | "warning" | "success";
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        `${UI_STACK.xs} rounded-sm px-4 py-3.5`,
        TONE_STAT_CARD[tone],
      )}
    >
      <p className={UI_TEXT.labelMuted}>{title}</p>
      {children}
    </div>
  );
}

function DetailList({ children }: { children: React.ReactNode }) {
  return <dl className={UI_STACK.md}>{children}</dl>;
}

function DetailRow({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="grid grid-cols-[7.5rem_minmax(0,1fr)] items-baseline gap-x-4 text-sm sm:grid-cols-[9rem_minmax(0,1fr)]">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0 text-foreground">{children}</dd>
    </div>
  );
}

const LeadDrawer = ({
  lead,
  onClose,
  onChangeStage,
  onAssign,
  onLogContact,
  onMarkLost,
}: LeadDrawerProps) => {
  const {
    can,
    addNote,
    setFollowUp,
    completeFollowUp,
    selectDepartureGroup,
    staffOptions,
    campaignOptions,
  } = useLeads();
  const router = useRouter();
  const words = useLeadText();
  const { label } = words;
  const t = useTranslations("leads.drawer");

  // Keyed by lead: a note typed on one lead must never be offered on the next one opened.
  const [draft, setDraft] = useState({ leadId: "", text: "" });
  const noteDraft = draft.leadId === lead?.id ? draft.text : "";
  const [addingNote, setAddingNote] = useState(false);
  const [followUpTarget, setFollowUpTarget] = useState<LeadListItem | null>(
    null,
  );
  const [groupSheetTarget, setGroupSheetTarget] = useState<LeadListItem | null>(
    null,
  );
  const [quoteTarget, setQuoteTarget] = useState<LeadListItem | null>(null);
  const [convertTarget, setConvertTarget] = useState<LeadListItem | null>(null);

  const submitNote = async (leadId: string) => {
    if (!noteDraft.trim()) return;
    setAddingNote(true);
    const result = await addNote(leadId, noteDraft.trim());
    setAddingNote(false);
    if (!result.ok) {
      toast.add({ title: t("noteFailed"), description: result.error });
      return;
    }
    setDraft({ leadId: "", text: "" });
  };

  const handleSelectGroup = async (
    lead: LeadListItem,
    group: AvailableGroupOption,
  ) => {
    const result = await selectDepartureGroup({
      leadId: lead.id,
      departureGroupId: group.id,
      groupLabel: `${group.groupName} (${group.groupCode})`,
    });
    setGroupSheetTarget(null);
    if (!result.ok) {
      toast.add({ title: t("groupFailed"), description: result.error });
      return;
    }
    toast.add({
      title: t("groupSelectedTitle"),
      description: group.groupName,
    });
  };

  const canConvert =
    can.convertToBooking &&
    lead !== null &&
    !lead.bookingId &&
    lead.selectedDepartureGroupId !== null &&
    (lead.stage === "DEPOSIT_PENDING" ||
      lead.stage === "NEGOTIATION" ||
      lead.stage === "PROPOSAL_SENT");

  return (
    <>
      <SetFollowUpDialog
        lead={followUpTarget}
        onClose={() => setFollowUpTarget(null)}
        onSubmit={async (input) => {
          if (!followUpTarget) return;
          const result = await setFollowUp({
            leadId: followUpTarget.id,
            ...input,
          });
          setFollowUpTarget(null);
          if (!result.ok) {
            toast.add({
              title: t("followUpFailed"),
              description: result.error,
            });
            return;
          }
          toast.add({ title: t("followUpScheduled") });
        }}
      />

      <FindAvailableGroupsSheet
        lead={groupSheetTarget}
        onClose={() => setGroupSheetTarget(null)}
        onSelect={(group) =>
          groupSheetTarget && handleSelectGroup(groupSheetTarget, group)
        }
      />

      <SendQuoteSheet
        lead={quoteTarget}
        onClose={() => setQuoteTarget(null)}
        onSent={() => setQuoteTarget(null)}
      />

      <ConvertToBookingDialog
        lead={convertTarget}
        onClose={() => setConvertTarget(null)}
        onConverted={() => setConvertTarget(null)}
      />

      <Sheet open={lead !== null} onOpenChange={(open) => !open && onClose()}>
        <SheetContent className="data-[side=right]:sm:max-w-xl w-full p-0 gap-0 flex flex-col">
          {lead && (
            <>
              <SheetHeader className="gap-4 px-6 pt-6 pb-5">
                <div className="flex items-start gap-4 pe-10">
                  <div
                    className={cn(
                      "size-12 rounded-full flex items-center justify-center font-semibold text-sm shrink-0",
                      lead.avatarTone,
                    )}
                    aria-hidden
                  >
                    {lead.initials}
                  </div>
                  <div className="min-w-0">
                    <SheetTitle className="text-xl font-semibold tracking-tight text-balance">
                      {lead.name}
                    </SheetTitle>
                    <div className={`${UI_TEXT.numberMuted} mt-0.5 flex items-center gap-0.5`}>
                      {lead.reference}
                      <CopyButton value={lead.reference} label={t("copyId")} />
                    </div>
                  </div>
                </div>

                <div className={`${UI_ROW.icon} flex-wrap`}>
                  <ToneBadge
                    tone={STAGE_TONES[lead.stage]}
                    icon={
                      <span
                        className={cn(
                          "size-1.5 rounded-full",
                          TONE_BAR[STAGE_TONES[lead.stage]],
                        )}
                        aria-hidden
                      />
                    }
                    label={label(STAGE_LABELS[lead.stage])}
                  />
                  <ToneBadge
                    tone={TEMPERATURE_TONES[lead.temperature]}
                    label={label(TEMPERATURE_LABELS[lead.temperature])}
                  />
                  <JourneyBadge lead={lead} />
                  {lead.quotaWaitlistInterest && (
                    <ToneBadge tone="warning" label={t("quotaWaitlist")} />
                  )}
                </div>
                <p className={UI_TEXT.meta}>
                  {t.rich("ownedBy", {
                    owner: () => <span className="text-foreground">{label(lead.assignedToName)}</span>,
                    source: label(SOURCE_LABELS[lead.source]),
                  })}
                </p>
              </SheetHeader>

              <div className="flex-1 overflow-y-auto custom-scroll flex flex-col gap-6 px-6 pt-5 pb-10">
                {/* Quick actions — WhatsApp leads since it is the agency's primary channel. */}
                <div className={UI_ROW.actions}>
                  {/* A lead from Messenger/Instagram has no number until the customer gives one. */}
                  {lead.mobileRaw && (
                    <>
                      <Button
                        size="sm"
                        render={
                          <a
                            href={whatsappLink(lead.mobileRaw)}
                            target="_blank"
                            rel="noreferrer noopener"
                          />
                        }
                      >
                        <MessageSquare /> WhatsApp
                      </Button>
                      <Button
                        size="sm"
                        variant="outline_without_border"
                        render={<a href={`tel:+${dialDigits(lead.mobileRaw)}`} />}
                      >
                        <PhoneCall /> {t("call")}
                      </Button>
                    </>
                  )}
                  {can.logContact && (
                    <Button
                      size="sm"
                      variant="outline_without_border"
                      onClick={() => onLogContact(lead)}
                      disabled={lead.isClosed}
                    >
                      <MessageSquare /> {t("logContact")}
                    </Button>
                  )}
                  {can.sendQuote && (
                    <Button
                      size="sm"
                      variant="outline_without_border"
                      onClick={() => setQuoteTarget(lead)}
                      disabled={lead.isClosed}
                    >
                      <FileText /> {t("sendQuote")}
                    </Button>
                  )}
                  {can.logContact && (
                    <Button
                      size="sm"
                      variant="outline_without_border"
                      onClick={() => setFollowUpTarget(lead)}
                      disabled={lead.isClosed}
                    >
                      <Calendar /> {t("setFollowUp")}
                    </Button>
                  )}
                </div>

                {/* Follow-up state — the single most important thing on this panel. */}
                {!lead.isClosed && (
                  <Callout
                    tone={
                      lead.followUpStatus === "OVERDUE"
                        ? "danger"
                        : lead.followUpStatus === "TODAY"
                          ? "warning"
                          : "neutral"
                    }
                    title={t("nextFollowUp")}
                  >
                    <p className={`${UI_TEXT.bodyStrong} ${UI_ROW.icon}`}>
                      {lead.followUpStatus === "OVERDUE" && (
                        <AlertCircle
                          className={`${UI_ICON.md} shrink-0 text-destructive`}
                          aria-hidden
                        />
                      )}
                      {words.followUp(
                        lead.nextFollowUpAt,
                        lead.daysUntilFollowUp,
                      )}
                    </p>
                    <p className={UI_TEXT.meta}>
                      {lead.followUpType
                        ? label(FOLLOW_UP_TYPE_LABELS[lead.followUpType])
                        : t("nothingScheduled")}
                      {lead.followUpOwnerName
                        ? ` · ${lead.followUpOwnerName}`
                        : ""}
                      {" · "}
                      {t("lastContact", {
                        when: words.past(lead.lastContactedAt, lead.daysSinceLastContact).toLowerCase(),
                      })}
                    </p>

                    {lead.followUpStatus === "OVERDUE" && (
                      <div className={`${UI_ROW.default} mt-2`}>
                        <PendingActionButton
                          size="sm"
                          variant="secondary"
                          pendingLabel={t("completing")}
                          onAction={async () => {
                            const result = await completeFollowUp(lead.id);
                            if (!result.ok) {
                              toast.add({
                                title: t("completeFailed"),
                                description: result.error,
                              });
                              return;
                            }
                            toast.add({ title: t("completed") });
                          }}
                        >
                          <CheckCircle2 /> {t("complete")}
                        </PendingActionButton>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => setFollowUpTarget(lead)}
                        >
                          <Calendar /> {t("reschedule")}
                        </Button>
                      </div>
                    )}
                  </Callout>
                )}

                {lead.stage === "LOST" && (
                  <Callout tone="danger" title={t("markedLost")}>
                    <p className={UI_TEXT.body}>
                      {lead.lostReason
                        ? label(LOST_REASON_LABELS[lead.lostReason])
                        : t("noReason")}
                    </p>
                    {lead.lostNote && (
                      <p className={UI_TEXT.meta}>
                        {lead.lostNote}
                      </p>
                    )}
                  </Callout>
                )}

                {canConvert && (
                  <Callout tone="success" title={t("readyToConvert")}>
                    <p className={UI_TEXT.body}>
                      {t("holdSeats", { count: lead.partySize })}
                    </p>
                    <Button
                      size="sm"
                      className="mt-2 self-start"
                      onClick={() => setConvertTarget(lead)}
                    >
                      <PackageCheck /> {t("createBooking")}
                    </Button>
                  </Callout>
                )}

                {lead.bookingId && (
                  <Callout tone="success" title={t("booked")}>
                    <p className={UI_TEXT.body}>
                      {t("bookedDesc")}
                    </p>
                  </Callout>
                )}

                {/* Journey interest / opportunity */}
                <DrawerSection title={t("journeyInterest")}>
                  <DetailList>
                    <DetailRow label={t("interestedIn")}>
                      {lead.interestedIn}
                    </DetailRow>
                    <DetailRow label={t("desiredPackage")}>
                      {label(lead.packageName)}
                    </DetailRow>
                    <DetailRow label={t("preferredPeriod")}>
                      {lead.preferredPeriod}
                    </DetailRow>
                    <DetailRow label={t("travellers")}>
                      <span className="inline-flex items-center gap-1.5">
                        <Users
                          className={UI_ICON.smMuted}
                          aria-hidden
                        />
                        {words.party(lead.adults, lead.children)}
                      </span>
                    </DetailRow>
                    <DetailRow label={t("room")}>
                      {label(ROOM_PREFERENCE_LABELS[lead.roomPreference])}
                    </DetailRow>
                    <DetailRow label={t("budget")}>
                      {lead.budgetRange}
                    </DetailRow>
                    {can.viewPipelineValue && (
                      <DetailRow label={t("estimatedValue")}>
                        <span
                          className={cn(
                            "inline-flex items-center gap-1.5 font-semibold tabular-nums",
                            TONE_TEXT.success,
                          )}
                        >
                          <TrendingUp className={UI_ICON.sm} aria-hidden />
                          {formatExactLKR(lead.estimatedValueLkr)}
                        </span>
                      </DetailRow>
                    )}
                  </DetailList>

                  {can.findGroups && !lead.isClosed && (
                    <div className="flex items-center gap-3">
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => setGroupSheetTarget(lead)}
                      >
                        <Search /> {t("findGroups")}
                      </Button>
                      {lead.selectedDepartureGroupId && (
                        <span className={`${UI_ROW.tight} ${UI_TEXT.meta}`}>
                          <Check
                            className={cn("size-3.5", TONE_TEXT.success)}
                            aria-hidden
                          />
                          {t("groupSelected")}
                        </span>
                      )}
                    </div>
                  )}
                </DrawerSection>

                {/* Contact */}
                <DrawerSection title={t("contact")}>
                  <DetailList>
                    <DetailRow label={t("mobile")}>
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        {lead.mobile ? <bdi dir="ltr">{lead.mobile}</bdi> : (
                          <span className="font-sans text-muted-foreground">
                            {t("noPhone")}
                          </span>
                        )}
                        {lead.mobileRaw && (
                          <CopyButton
                            value={`+${dialDigits(lead.mobileRaw)}`}
                            label={t("copyMobile")}
                          />
                        )}
                      </span>
                    </DetailRow>
                    <DetailRow label={t("email")}>
                      {lead.email ? (
                        <span className="inline-flex items-center gap-1 break-all">
                          {lead.email}
                          <CopyButton
                            value={lead.email}
                            label={t("copyEmail")}
                          />
                        </span>
                      ) : (
                        <span className="text-muted-foreground">
                          {t("notProvided")}
                        </span>
                      )}
                    </DetailRow>
                    <DetailRow label={t("city")}>
                      <span className="inline-flex items-center gap-1.5">
                        <MapPin
                          className={UI_ICON.smMuted}
                          aria-hidden
                        />
                        {lead.city}
                      </span>
                    </DetailRow>
                    <DetailRow label={t("language")}>
                      {lead.preferredLanguage}
                    </DetailRow>
                    <DetailRow label={t("channel")}>
                      {label(CONTACT_CHANNEL_LABELS[lead.preferredChannel])}
                    </DetailRow>
                  </DetailList>
                </DrawerSection>

                <ConsentCard
                  embedded
                  consentStatus={lead.consentStatus}
                  consentSource={lead.consentSource}
                  consentAt={lead.consentAt}
                  doNotContact={lead.doNotContact}
                  contactableChannels={lead.contactableChannels}
                  canManage
                  onSave={(input) =>
                    updateLeadConsentAction({ leadId: lead.id, ...input })
                  }
                />

                {/* Manasik Decision — the Sales Intelligence Engine, on request only. */}
                {can.useCopilot && !lead.isClosed && (
                  <ManasikDecision
                    key={lead.id}
                    lead={lead}
                    onViewAllGroups={setGroupSheetTarget}
                  />
                )}

                {can.viewQuotes && lead.quotes.length > 0 && (
                  <DrawerSection title={t("quotes")}>
                    <ol className={UI_STACK.md}>
                      {lead.quotes.map((quote) => (
                        <li
                          key={quote.id}
                          className={`${UI_ROW.between} gap-3 text-sm`}
                        >
                          <span className={`${UI_ROW.default} min-w-0`}>
                            <span className="tabular-nums text-foreground">
                              {quote.reference}
                            </span>
                            <ToneBadge
                              tone={QUOTE_STATUS_TONE[quote.status]}
                              label={label(QUOTE_STATUS_LABEL[quote.status])}
                            />
                          </span>
                          <span className="text-end">
                            <span className="block tabular-nums text-foreground">
                              {formatExactLKR(quote.totalLkr)}
                            </span>
                            <span className={`${UI_TEXT.meta} block`}>
                              {t("validUntil", { date: words.dateTime(quote.validUntil) })}
                            </span>
                          </span>
                        </li>
                      ))}
                    </ol>
                  </DrawerSection>
                )}

                {/* Stage control */}
                {can.changeStage && (
                  <DrawerSection
                    title={t("pipeline")}
                    description={t("pipelineDesc")}
                  >
                    <div className="flex flex-wrap gap-1.5">
                      {ACTIVE_STAGE_ORDER.map((stage) => {
                        const isCurrent = stage === lead.stage;
                        return (
                          <Button
                            key={stage}
                            variant={isCurrent ? "secondary" : "ghost"}
                            size="sm"
                            aria-pressed={isCurrent}
                            onClick={() =>
                              !isCurrent && onChangeStage(lead, stage)
                            }
                            className={cn(
                              "gap-1.5",
                              !isCurrent && "text-muted-foreground",
                            )}
                          >
                            <span
                              className={cn(
                                "size-1.5 rounded-full",
                                TONE_BAR[STAGE_TONES[stage]],
                              )}
                              aria-hidden
                            />
                            {label(STAGE_LABELS[stage])}
                          </Button>
                        );
                      })}
                    </div>
                    {!lead.isClosed && (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="self-start text-destructive hover:bg-destructive/10 hover:text-destructive"
                        onClick={() => onMarkLost(lead)}
                      >
                        <Ban /> {t("markLost")}
                      </Button>
                    )}
                  </DrawerSection>
                )}

                {/* Internal notes */}
                <DrawerSection
                  title={t("notes")}
                  description={t("notesDesc")}
                >
                  {lead.notes.length === 0 ? (
                    <p className={UI_TEXT.bodyMuted}>
                      {t("noNotes")}
                    </p>
                  ) : (
                    <ol className={UI_STACK.card}>
                      {lead.notes.map((note) => (
                        <li key={note.id} className="text-sm">
                          <p className="whitespace-pre-wrap text-foreground">
                            {note.body}
                          </p>
                          <p className={`${UI_TEXT.meta} mt-1`}>
                            {note.authorName} · {words.dateTime(note.createdAt)}
                          </p>
                        </li>
                      ))}
                    </ol>
                  )}
                  {can.addNote && (
                    <div className={UI_STACK.sm}>
                      <InputGroup className="h-20">
                        <InputGroupTextarea
                          rows={2}
                          value={noteDraft}
                          onChange={(event) => setDraft({ leadId: lead.id, text: event.target.value })}
                          placeholder={t("notePlaceholder")}
                          aria-label={t("noteAria")}
                          className="p-2.5 text-sm"
                        />
                      </InputGroup>
                      <Button
                        size="sm"
                        variant="secondary"
                        className="self-start"
                        disabled={!noteDraft.trim() || addingNote}
                        onClick={() => submitNote(lead.id)}
                      >
                        <Plus /> {t("addNote")}
                      </Button>
                    </div>
                  )}
                </DrawerSection>

                {/* Ownership */}
                <DrawerSection title={t("ownership")}>
                  <DetailList>
                    <DetailRow label={t("assignedOwner")}>
                      {can.assignLeads ? (
                        <DropdownMenu>
                          <DropdownMenuTrigger
                            render={
                              <Button
                                variant="ghost"
                                size="sm"
                                className="-ms-2 gap-1.5"
                              >
                                <UserCheck className={UI_ICON.sm} aria-hidden />
                                {label(lead.assignedToName)}
                                <ChevronDown className={UI_ICON.sm} aria-hidden />
                              </Button>
                            }
                          />
                          <DropdownMenuContent align="start">
                            <DropdownMenuLabel>{t("reassignTo")}</DropdownMenuLabel>
                            {staffOptions.map((staff) => (
                              <DropdownMenuItem
                                key={staff.id}
                                disabled={staff.id === lead.assignedToId}
                                onClick={() => onAssign(lead, staff.id)}
                              >
                                {staff.name}
                              </DropdownMenuItem>
                            ))}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      ) : (
                        label(lead.assignedToName)
                      )}
                    </DetailRow>
                    <DetailRow label={t("source")}>
                      {label(SOURCE_LABELS[lead.source])}
                    </DetailRow>
                    {lead.campaignReference && (
                      <DetailRow label={t("campaign")}>
                        {lead.campaignReference}
                      </DetailRow>
                    )}
                    {lead.referralName && (
                      <DetailRow label={t("referredBy")}>
                        {lead.referralName}
                      </DetailRow>
                    )}
                    <DetailRow label={t("created")}>
                      {words.dateTime(lead.createdAt)} · {t("age", { count: lead.ageInDays })}
                    </DetailRow>
                  </DetailList>
                </DrawerSection>

                {/* Campaign attribution */}
                <DrawerSection title={t("attribution")}>
                  <div className={UI_STACK.sm}>
                    <Select
                      value={lead.campaignId ?? "NONE"}
                      onValueChange={(value) =>
                        setLeadCampaignAction({
                          leadId: lead.id,
                          campaignId: value === "NONE" ? null : value,
                          attributionType: lead.attributionType,
                        }).then((result) => {
                          if (!result.ok) {
                            toast.add({
                              title: t("attributeFailed"),
                              description: result.error,
                            });
                            return;
                          }
                          router.refresh();
                        })
                      }
                    >
                      <SelectTrigger
                        className="h-9 text-sm"
                        aria-label={t("campaign")}
                      >
                        <SelectValue>{() => campaignOptions.find((c) => c.id === lead.campaignId)?.name ?? t("noCampaign")}</SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="NONE">{t("noCampaign")}</SelectItem>
                        {campaignOptions.map((c) => (
                          <SelectItem key={c.id} value={c.id}>
                            {c.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    {lead.campaignId && (
                      <Select
                        value={lead.attributionType}
                        onValueChange={(value) =>
                          setLeadCampaignAction({
                            leadId: lead.id,
                            campaignId: lead.campaignId,
                            attributionType: value as
                              "DIRECT" | "ASSISTED" | "UNKNOWN",
                          }).then((result) => {
                            if (!result.ok) {
                              toast.add({
                                title: t("attributionFailed"),
                                description: result.error,
                              });
                              return;
                            }
                            router.refresh();
                          })
                        }
                      >
                        <SelectTrigger
                          className="h-9 text-sm"
                          aria-label={t("certainty")}
                        >
                          <SelectValue>{() => ({ UNKNOWN: t("unknownCertainty"), DIRECT: t("direct"), ASSISTED: t("assisted") })[lead.attributionType]}</SelectValue>
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="UNKNOWN">
                            {t("unknownCertainty")}
                          </SelectItem>
                          <SelectItem value="DIRECT">{t("direct")}</SelectItem>
                          <SelectItem value="ASSISTED">{t("assisted")}</SelectItem>
                        </SelectContent>
                      </Select>
                    )}
                  </div>
                </DrawerSection>

                {/* Activity trail */}
                <DrawerSection title={t("activity")}>
                  {lead.activity.length === 0 ? (
                    <p className={UI_TEXT.bodyMuted}>
                      {t("noActivity")}
                    </p>
                  ) : (
                    <ol className={`${UI_STACK.card} border-s border-border/60 ps-5`}>
                      {lead.activity.map((entry) => (
                        <li key={entry.id} className="relative">
                          <span
                            className="absolute -start-[1.6875rem] top-1.5 size-1.5 rounded-full bg-muted-foreground/40 ring-4 ring-card"
                            aria-hidden
                          />
                          <p className={UI_TEXT.body}>
                            {entry.message}
                          </p>
                          <p className={`${UI_TEXT.meta} mt-0.5`}>
                            <ActorChip name={entry.actorName} inline /> ·{" "}
                            {words.dateTime(entry.createdAt)}
                          </p>
                        </li>
                      ))}
                    </ol>
                  )}
                </DrawerSection>
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>
    </>
  );
};

export default LeadDrawer;
