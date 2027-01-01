"use client";

import { useTranslations } from "next-intl";
import { useDataLabel } from "@/lib/i18n/use-data-label";
import PageHeader from "@/components/shared/page-header";
import {
  Tabs,
  TabsList,
  TabsTrigger,
} from "@/components/animate-ui/components/animate/tabs";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { UI_ICON, UI_ROW, UI_TEXT } from "@/design-tokens";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ToneBadge } from "@/components/ui/tone-badge";
import { toast } from "@/components/ui/toast";
import { sendViaWhatsApp } from "@/lib/inbox/quick-chat/send-via-whatsapp";
import type { PilgrimCapabilities } from "@/lib/access/pilgrims-access";
import type { PilgrimTabId } from "@/lib/access/pilgrims-access";
import type { StaffRole } from "@/lib/access/departure-groups-access";
import type { DepartureGroupPilgrimDocumentRow } from "@/lib/types/departure-groups";
import {
  CalendarDays,
  MessageCircle,
  MoreVertical,
  StickyNote,
  Ticket,
  UserRound,
} from "lucide-react";
import React, { useState } from "react";

import type { PilgrimProfile } from "../../types";
import { addPilgrimNoteAction } from "../../actions";
import {
  JOURNEY_STATUS_LABELS,
  JOURNEY_STATUS_TONES,
  JOURNEY_TYPE_LABELS,
  PAYMENT_STATUS_TONES,
  VISA_STATUS_LABELS,
  VISA_STATUS_TONES,
  daysRemainingLabel,
  whatsappLink,
} from "../../utils";
import OverviewTab from "./tabs/overview-tab";
import PersonalTab from "./tabs/personal-tab";
import DocumentsTab from "./tabs/documents-tab";
import VisaTab from "./tabs/visa-tab";
import PaymentsTab from "./tabs/payments-tab";
import TravelTab from "./tabs/travel-tab";
import SupportTab from "./tabs/support-tab";
import ActivityTab from "./tabs/activity-tab";

const TAB_LABELS: Record<PilgrimTabId, string> = {
  overview: "Overview",
  personal: "Personal & Contact",
  documents: "Documents",
  visa: "Visa",
  payments: "Payments",
  travel: "Travel & Rooming",
  support: "Support & Medical",
  activity: "Activity",
};

interface PilgrimDetailViewProps {
  profile: PilgrimProfile;
  documents: DepartureGroupPilgrimDocumentRow[];
  role: StaffRole;
  can: PilgrimCapabilities;
  visibleTabs: PilgrimTabId[];
  initialTab: PilgrimTabId;
}

const PilgrimDetailView = ({
  profile,
  documents,
  can,
  visibleTabs,
  initialTab,
}: PilgrimDetailViewProps) => {
  const td = useTranslations("pilgrims");
  const say = useDataLabel();
  const { person, activeJourney } = profile;
  const [tab, setTab] = useState<PilgrimTabId>(initialTab);
  const [noteOpen, setNoteOpen] = useState(false);
  const [note, setNote] = useState("");
  const [savingNote, setSavingNote] = useState(false);

  const goToTab = (next: PilgrimTabId) => {
    setTab(next);
    if (typeof window !== "undefined")
      window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const saveNote = async () => {
    if (!note.trim()) return;
    setSavingNote(true);
    const result = await addPilgrimNoteAction({ pilgrimId: person.id, note });
    setSavingNote(false);
    if (!result.ok) {
      toast.add({ title: say("Could not save note"), description: result.error });
      return;
    }
    toast.add({ title: say("Note added") });
    setNote("");
    setNoteOpen(false);
  };

  const renderTab = () => {
    switch (tab) {
      case "overview":
        return (
          <OverviewTab
            profile={profile}
            visibleTabs={visibleTabs}
            onNavigate={goToTab}
          />
        );
      case "personal":
        return <PersonalTab person={person} can={can} />;
      case "documents":
        return (
          <DocumentsTab profile={profile} documents={documents} can={can} />
        );
      case "visa":
        return <VisaTab profile={profile} can={can} />;
      case "payments":
        return <PaymentsTab profile={profile} can={can} />;
      case "travel":
        return <TravelTab profile={profile} />;
      case "support":
        return <SupportTab profile={profile} can={can} />;
      case "activity":
        return <ActivityTab profile={profile} />;
      default:
        return null;
    }
  };

  return (
    <div className="mx-auto flex w-full flex-col gap-8 pb-10">
      <div>
        <PageHeader
          breadcrumb={[
            { title: "Home", link: "/dashboard" },
            { title: "Pilgrims", link: "/pilgrims" },
            { title: person.full_name, link: `/pilgrims/${person.id}` },
          ]}
          title={person.full_name}
          subTitle={td("record", { reference: person.reference })}
          action={
            <div className="flex items-center gap-3">
              <Button
                onClick={() =>
                  sendViaWhatsApp({
                    channel: "WHATSAPP",
                    to: person.whatsapp_number,
                    contactName: person.full_name,
                    fallbackUrl: whatsappLink(person.whatsapp_number),
                  })
                }
              >
                <MessageCircle />{" "}{say("Send WhatsApp")}
              </Button>
              <Button
                variant="outline_without_border"
                aria-expanded={noteOpen}
                onClick={() => setNoteOpen((v) => !v)}
              >
                <StickyNote />{" "}{say("Add Note")}
              </Button>
              <DropdownMenu>
                <DropdownMenuTrigger
                  render={
                    <Button
                      variant="outline_without_border"
                      size="icon"
                      aria-label={say("More pilgrim actions")}
                    >
                      <MoreVertical />
                    </Button>
                  }
                />
                <DropdownMenuContent align="end">
                  <DropdownMenuItem disabled>
                    {say("Move to another group (soon)")}
                  </DropdownMenuItem>
                  <DropdownMenuItem disabled>
                    {say("Replace pilgrim (soon)")}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          }
        />

        {/* Identity strip: status language plus the current enrolment. */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-4">
          {activeJourney ? (
            <>
              <div className={UI_ROW.actions}>
                <ToneBadge
                  tone="brand"
                  label={
                    say(JOURNEY_TYPE_LABELS[activeJourney.journeyType] ??
                    activeJourney.journeyType)
                  }
                />
                <ToneBadge
                  tone={JOURNEY_STATUS_TONES[activeJourney.journeyStatus]}
                  label={say(JOURNEY_STATUS_LABELS[activeJourney.journeyStatus])}
                />
                <ToneBadge
                  tone={
                    VISA_STATUS_TONES[activeJourney.visaStatus] ?? "neutral"
                  }
                  label={
                    say(VISA_STATUS_LABELS[activeJourney.visaStatus] ??
                    activeJourney.visaStatus)
                  }
                />
                {activeJourney.outstandingBalance > 0 && (
                  <ToneBadge
                    tone={
                      PAYMENT_STATUS_TONES[activeJourney.paymentStatus] ??
                      "warning"
                    }
                    label={say("Payment Attention")}
                  />
                )}
              </div>

              <div
                className={`${UI_TEXT.bodyMuted} flex flex-wrap items-center gap-x-5 gap-y-1`}
              >
                <span className={UI_ROW.icon}>
                  <CalendarDays className={UI_ICON.sm} />
                  <strong className="font-medium text-foreground">
                    {activeJourney.groupName}
                  </strong>
                  · {activeJourney.departureDate}
                </span>
                <span>{daysRemainingLabel(activeJourney.daysToDeparture)}</span>
                <span className={UI_ROW.icon}>
                  <Ticket className={UI_ICON.sm} />
                  {activeJourney.bookingReference}
                </span>
                <span className={UI_ROW.icon}>
                  <UserRound className={UI_ICON.sm} />
                  {activeJourney.primaryContactName}
                </span>
              </div>
            </>
          ) : (
            <p className={UI_TEXT.bodyMuted}>
              {say("This person is not yet enrolled on a departure group.")}
            </p>
          )}
        </div>
      </div>

      {noteOpen && (
        <Card className="gap-3">
          <Textarea
            aria-label={say("Internal note")}
            placeholder={say("Add an internal note…")}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
          <div className={UI_ROW.footer}>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setNoteOpen(false)}
            >
              {say("Cancel")}
            </Button>
            <Button
              size="sm"
              onClick={saveNote}
              disabled={savingNote || !note.trim()}
            >
              {savingNote ? say("Saving…") : say("Save Note")}
            </Button>
          </div>
        </Card>
      )}

      <div>
        <Tabs
          value={tab}
          onValueChange={(next) => goToTab(next as PilgrimTabId)}
        >
          <TabsList mdShadow className="w-full">
            {visibleTabs.map((id) => (
              <TabsTrigger key={id} value={id}>
                {say(TAB_LABELS[id])}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
        <div className="mt-6 min-h-100">{renderTab()}</div>
      </div>
    </div>
  );
};

export default PilgrimDetailView;
