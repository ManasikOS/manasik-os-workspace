"use client";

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
  followUpLabel,
  formatDateTime,
  formatExactLKR,
  partySizeLabel,
  pastLabel,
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
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      toast.add({
        title: "Could not copy",
        description: "Your browser blocked clipboard access.",
      });
    }
  };

  return (
    <Button
      variant="ghost"
      size="icon-xs"
      onClick={copy}
      aria-label={`Copy ${label}`}
      title={copied ? "Copied" : `Copy ${label}`}
    >
      {copied ? (
        <Check className={cn("size-3.5", TONE_TEXT.success)} />
      ) : (
        <Copy className="size-3.5 text-muted-foreground" />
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
      className="flex flex-col gap-4 border-t border-border/60 pt-6"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3
            id={headingId}
            className="text-sm font-semibold tracking-tight text-foreground"
          >
            {title}
          </h3>
          {description && (
            <p className="mt-0.5 text-xs text-muted-foreground">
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
        "flex flex-col gap-1 rounded-md px-4 py-3.5",
        TONE_STAT_CARD[tone],
      )}
    >
      <p className="text-xs font-medium text-muted-foreground">{title}</p>
      {children}
    </div>
  );
}

function DetailList({ children }: { children: React.ReactNode }) {
  return <dl className="flex flex-col gap-3">{children}</dl>;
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
      toast.add({ title: "Could not add note", description: result.error });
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
      toast.add({ title: "Could not select group", description: result.error });
      return;
    }
    toast.add({
      title: "Departure group selected",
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
              title: "Could not schedule follow-up",
              description: result.error,
            });
            return;
          }
          toast.add({ title: "Follow-up scheduled" });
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
                <div className="flex items-start gap-4 pr-10">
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
                    <div className="mt-0.5 flex items-center gap-0.5 text-xs text-muted-foreground tabular-nums">
                      {lead.reference}
                      <CopyButton value={lead.reference} label="lead ID" />
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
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
                    label={STAGE_LABELS[lead.stage]}
                  />
                  <ToneBadge
                    tone={TEMPERATURE_TONES[lead.temperature]}
                    label={TEMPERATURE_LABELS[lead.temperature]}
                  />
                  <JourneyBadge lead={lead} />
                  {lead.quotaWaitlistInterest && (
                    <ToneBadge tone="warning" label="Quota waitlist" />
                  )}
                </div>
                <p className="text-xs text-muted-foreground">
                  Owned by{" "}
                  <span className="text-foreground">{lead.assignedToName}</span>{" "}
                  · via {SOURCE_LABELS[lead.source]}
                </p>
              </SheetHeader>

              <div className="flex-1 overflow-y-auto custom-scroll flex flex-col gap-6 px-6 pt-5 pb-10">
                {/* Quick actions — WhatsApp leads since it is the agency's primary channel. */}
                <div className="flex flex-wrap items-center gap-2">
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
                        <PhoneCall /> Call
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
                      <MessageSquare /> Log contact
                    </Button>
                  )}
                  {can.sendQuote && (
                    <Button
                      size="sm"
                      variant="outline_without_border"
                      onClick={() => setQuoteTarget(lead)}
                      disabled={lead.isClosed}
                    >
                      <FileText /> Send quote
                    </Button>
                  )}
                  {can.logContact && (
                    <Button
                      size="sm"
                      variant="outline_without_border"
                      onClick={() => setFollowUpTarget(lead)}
                      disabled={lead.isClosed}
                    >
                      <Calendar /> Set follow-up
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
                    title="Next follow-up"
                  >
                    <p className="flex items-center gap-1.5 text-sm font-medium text-foreground">
                      {lead.followUpStatus === "OVERDUE" && (
                        <AlertCircle
                          className="size-4 shrink-0 text-destructive"
                          aria-hidden
                        />
                      )}
                      {followUpLabel(
                        lead.nextFollowUpAt,
                        lead.daysUntilFollowUp,
                      )}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {lead.followUpType
                        ? FOLLOW_UP_TYPE_LABELS[lead.followUpType]
                        : "Nothing scheduled"}
                      {lead.followUpOwnerName
                        ? ` · ${lead.followUpOwnerName}`
                        : ""}
                      {" · Last contact "}
                      {pastLabel(
                        lead.lastContactedAt,
                        lead.daysSinceLastContact,
                      ).toLowerCase()}
                    </p>

                    {lead.followUpStatus === "OVERDUE" && (
                      <div className="mt-2 flex items-center gap-2">
                        <PendingActionButton
                          size="sm"
                          variant="secondary"
                          pendingLabel="Completing…"
                          onAction={async () => {
                            const result = await completeFollowUp(lead.id);
                            if (!result.ok) {
                              toast.add({
                                title: "Could not complete follow-up",
                                description: result.error,
                              });
                              return;
                            }
                            toast.add({ title: "Follow-up marked complete" });
                          }}
                        >
                          <CheckCircle2 /> Complete
                        </PendingActionButton>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => setFollowUpTarget(lead)}
                        >
                          <Calendar /> Reschedule
                        </Button>
                      </div>
                    )}
                  </Callout>
                )}

                {lead.stage === "LOST" && (
                  <Callout tone="danger" title="Marked lost">
                    <p className="text-sm text-foreground">
                      {lead.lostReason
                        ? LOST_REASON_LABELS[lead.lostReason]
                        : "No reason recorded"}
                    </p>
                    {lead.lostNote && (
                      <p className="text-xs text-muted-foreground">
                        {lead.lostNote}
                      </p>
                    )}
                  </Callout>
                )}

                {canConvert && (
                  <Callout tone="success" title="Ready to convert">
                    <p className="text-sm text-foreground">
                      A departure group is selected. Create the booking to hold{" "}
                      {lead.partySize} seat{lead.partySize === 1 ? "" : "s"}.
                    </p>
                    <Button
                      size="sm"
                      className="mt-2 self-start"
                      onClick={() => setConvertTarget(lead)}
                    >
                      <PackageCheck /> Create booking &amp; hold seats
                    </Button>
                  </Callout>
                )}

                {lead.bookingId && (
                  <Callout tone="success" title="Booked">
                    <p className="text-sm text-foreground">
                      This lead converted to a booking. See Departure Groups for
                      the pilgrim and payment record.
                    </p>
                  </Callout>
                )}

                {/* Journey interest / opportunity */}
                <DrawerSection title="Journey interest">
                  <DetailList>
                    <DetailRow label="Interested in">
                      {lead.interestedIn}
                    </DetailRow>
                    <DetailRow label="Desired package">
                      {lead.packageName}
                    </DetailRow>
                    <DetailRow label="Preferred period">
                      {lead.preferredPeriod}
                    </DetailRow>
                    <DetailRow label="Travellers">
                      <span className="inline-flex items-center gap-1.5">
                        <Users
                          className="size-3.5 text-muted-foreground"
                          aria-hidden
                        />
                        {partySizeLabel(lead.adults, lead.children)}
                      </span>
                    </DetailRow>
                    <DetailRow label="Room preference">
                      {ROOM_PREFERENCE_LABELS[lead.roomPreference]}
                    </DetailRow>
                    <DetailRow label="Budget range">
                      {lead.budgetRange}
                    </DetailRow>
                    {can.viewPipelineValue && (
                      <DetailRow label="Estimated value">
                        <span
                          className={cn(
                            "inline-flex items-center gap-1.5 font-semibold tabular-nums",
                            TONE_TEXT.success,
                          )}
                        >
                          <TrendingUp className="size-3.5" aria-hidden />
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
                        <Search /> Find available groups
                      </Button>
                      {lead.selectedDepartureGroupId && (
                        <span className="flex items-center gap-1 text-xs text-muted-foreground">
                          <Check
                            className={cn("size-3.5", TONE_TEXT.success)}
                            aria-hidden
                          />
                          Group selected
                        </span>
                      )}
                    </div>
                  )}
                </DrawerSection>

                {/* Contact */}
                <DrawerSection title="Contact">
                  <DetailList>
                    <DetailRow label="Mobile / WhatsApp">
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        {lead.mobile || (
                          <span className="font-sans text-muted-foreground">
                            No phone yet
                          </span>
                        )}
                        {lead.mobileRaw && (
                          <CopyButton
                            value={`+${dialDigits(lead.mobileRaw)}`}
                            label="mobile number"
                          />
                        )}
                      </span>
                    </DetailRow>
                    <DetailRow label="Email">
                      {lead.email ? (
                        <span className="inline-flex items-center gap-1 break-all">
                          {lead.email}
                          <CopyButton
                            value={lead.email}
                            label="email address"
                          />
                        </span>
                      ) : (
                        <span className="text-muted-foreground">
                          Not provided
                        </span>
                      )}
                    </DetailRow>
                    <DetailRow label="City">
                      <span className="inline-flex items-center gap-1.5">
                        <MapPin
                          className="size-3.5 text-muted-foreground"
                          aria-hidden
                        />
                        {lead.city}
                      </span>
                    </DetailRow>
                    <DetailRow label="Language">
                      {lead.preferredLanguage}
                    </DetailRow>
                    <DetailRow label="Preferred channel">
                      {CONTACT_CHANNEL_LABELS[lead.preferredChannel]}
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
                  <DrawerSection title="Quotes">
                    <ol className="flex flex-col gap-3">
                      {lead.quotes.map((quote) => (
                        <li
                          key={quote.id}
                          className="flex items-center justify-between gap-3 text-sm"
                        >
                          <span className="flex min-w-0 items-center gap-2">
                            <span className="tabular-nums text-foreground">
                              {quote.reference}
                            </span>
                            <ToneBadge
                              tone={QUOTE_STATUS_TONE[quote.status]}
                              label={QUOTE_STATUS_LABEL[quote.status]}
                            />
                          </span>
                          <span className="text-right">
                            <span className="block tabular-nums text-foreground">
                              {formatExactLKR(quote.totalLkr)}
                            </span>
                            <span className="block text-xs text-muted-foreground">
                              Valid until {formatDateTime(quote.validUntil)}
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
                    title="Pipeline"
                    description="Move this lead to a different stage."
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
                            {STAGE_LABELS[stage]}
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
                        <Ban /> Mark as lost…
                      </Button>
                    )}
                  </DrawerSection>
                )}

                {/* Internal notes */}
                <DrawerSection
                  title="Internal notes"
                  description="Visible to staff only — never shown to the customer."
                >
                  {lead.notes.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                      No notes yet.
                    </p>
                  ) : (
                    <ol className="flex flex-col gap-4">
                      {lead.notes.map((note) => (
                        <li key={note.id} className="text-sm">
                          <p className="whitespace-pre-wrap text-foreground">
                            {note.body}
                          </p>
                          <p className="mt-1 text-xs text-muted-foreground">
                            {note.authorName} · {formatDateTime(note.createdAt)}
                          </p>
                        </li>
                      ))}
                    </ol>
                  )}
                  {can.addNote && (
                    <div className="flex flex-col gap-2">
                      <InputGroup className="h-20">
                        <InputGroupTextarea
                          rows={2}
                          value={noteDraft}
                          onChange={(event) => setDraft({ leadId: lead.id, text: event.target.value })}
                          placeholder="Add an internal note…"
                          aria-label="Add an internal note"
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
                        <Plus /> Add note
                      </Button>
                    </div>
                  )}
                </DrawerSection>

                {/* Ownership */}
                <DrawerSection title="Ownership & source">
                  <DetailList>
                    <DetailRow label="Assigned owner">
                      {can.assignLeads ? (
                        <DropdownMenu>
                          <DropdownMenuTrigger
                            render={
                              <Button
                                variant="ghost"
                                size="sm"
                                className="-ml-2 gap-1.5"
                              >
                                <UserCheck className="size-3.5" aria-hidden />
                                {lead.assignedToName}
                                <ChevronDown className="size-3.5" aria-hidden />
                              </Button>
                            }
                          />
                          <DropdownMenuContent align="start">
                            <DropdownMenuLabel>Reassign to</DropdownMenuLabel>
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
                        lead.assignedToName
                      )}
                    </DetailRow>
                    <DetailRow label="Source">
                      {SOURCE_LABELS[lead.source]}
                    </DetailRow>
                    {lead.campaignReference && (
                      <DetailRow label="Campaign">
                        {lead.campaignReference}
                      </DetailRow>
                    )}
                    {lead.referralName && (
                      <DetailRow label="Referred by">
                        {lead.referralName}
                      </DetailRow>
                    )}
                    <DetailRow label="Created">
                      {formatDateTime(lead.createdAt)} · {lead.ageInDays} day
                      {lead.ageInDays === 1 ? "" : "s"} old
                    </DetailRow>
                  </DetailList>
                </DrawerSection>

                {/* Campaign attribution */}
                <DrawerSection title="Campaign attribution">
                  <div className="flex flex-col gap-2">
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
                              title: "Could not attribute lead",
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
                        aria-label="Campaign"
                      >
                        <SelectValue placeholder="No campaign" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="NONE">No campaign</SelectItem>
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
                                title: "Could not update attribution",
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
                          aria-label="Attribution certainty"
                        >
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="UNKNOWN">
                            Unknown certainty
                          </SelectItem>
                          <SelectItem value="DIRECT">Direct</SelectItem>
                          <SelectItem value="ASSISTED">Assisted</SelectItem>
                        </SelectContent>
                      </Select>
                    )}
                  </div>
                </DrawerSection>

                {/* Activity trail */}
                <DrawerSection title="Activity">
                  {lead.activity.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                      Nothing recorded yet.
                    </p>
                  ) : (
                    <ol className="flex flex-col gap-4 border-l border-border/60 pl-5">
                      {lead.activity.map((entry) => (
                        <li key={entry.id} className="relative">
                          <span
                            className="absolute -left-[1.6875rem] top-1.5 size-1.5 rounded-full bg-muted-foreground/40 ring-4 ring-card"
                            aria-hidden
                          />
                          <p className="text-sm text-foreground">
                            {entry.message}
                          </p>
                          <p className="mt-0.5 text-xs text-muted-foreground">
                            <ActorChip name={entry.actorName} inline /> ·{" "}
                            {formatDateTime(entry.createdAt)}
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
