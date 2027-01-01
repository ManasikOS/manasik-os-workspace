"use client";

import { useLocale } from "next-intl";
import { useTranslations } from "next-intl";
import { useDataLabel } from "@/lib/i18n/use-data-label";
import { useState } from "react";
import {
  ArrowRightLeft,
  Ban,
  CalendarDays,
  FileText,
  MegaphoneIcon,
  MoreVertical,
  Pencil,
  Phone,
  TriangleAlert,
  Users,
  Wallet,
} from "lucide-react";

import { useProgressRouter as useRouter } from "@/hooks/use-progress-router";
import {
  Tabs,
  TabsList,
  TabsTrigger,
} from "@/components/animate-ui/components/animate/tabs";
import PageHeader from "@/components/shared/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { UI_ICON, UI_ROW, UI_TEXT } from "@/design-tokens";
import { type StaffRole } from "@/lib/access/departure-groups-access";
import type {
  BookingCampaignAttribution,
  CampaignOption,
} from "@/lib/data/marketing/campaigns-repository";

import { useDepartureCapabilities } from "@/app/(main)/departure-groups/capabilities-context";
import type { ChargeDescriptionContext } from "@/app/(main)/departure-groups/billing-description";
import { BookingStatusBadge } from "@/app/(main)/departure-groups/components/status-badges";
import CancelBookingDialog from "@/app/(main)/departure-groups/[groupId]/components/cancel-booking-dialog";
import EditBookingDialog from "@/app/(main)/departure-groups/[groupId]/components/edit-booking-dialog";
import InvoicePreviewDialog from "@/app/(main)/departure-groups/[groupId]/components/invoice-preview-dialog";
import MoveBookingDialog from "@/app/(main)/departure-groups/[groupId]/components/move-booking-dialog";
import RecordPaymentDialog from "@/app/(main)/departure-groups/[groupId]/components/record-payment-dialog";
import SendReminderDialog, {
  type ReminderKind,
} from "@/app/(main)/departure-groups/[groupId]/components/send-reminder-dialog";
import type {
  DepartureGroupAccommodation,
  DepartureGroupBooking,
  DepartureGroupFlight,
  DepartureGroupListItem,
  DepartureGroupManifestRow,
  DepartureGroupPackageSnapshot,
  DepartureGroupTransport,
  GroupActivityLog,
  MoveTargetGroupOption,
  ServiceAddon,
  TravellerRelationship,
} from "@/app/(main)/departure-groups/types";
import { ROOM_TYPE_LABELS, formatDate } from "@/app/(main)/departure-groups/utils";

import BookingAiAnalysisTab from "./booking-ai-analysis-tab";
import BookingChargesTab from "./booking-charges-tab";
import BookingOverviewTab from "./booking-overview-tab";
import BookingPaymentsTab from "./booking-payments-tab";
import { BookingActivityTab, BookingDocumentsTab } from "./booking-records-tabs";
import BookingTravellersTab from "./booking-travellers-tab";

export type BookingTabId =
  | "overview"
  | "travellers"
  | "charges"
  | "payments"
  | "documents"
  | "activity"
  | "ai-analysis";

const TAB_LABELS: Record<BookingTabId, string> = {
  overview: "Overview",
  travellers: "Travellers",
  charges: "Commercials",
  payments: "Payments",
  documents: "Documents",
  activity: "Activity",
  "ai-analysis": "AI Analysis",
};

export interface BookingDetailViewProps {
  booking: DepartureGroupBooking;
  travellers: DepartureGroupManifestRow[];
  group: DepartureGroupListItem;
  snapshot: DepartureGroupPackageSnapshot;
  activity: GroupActivityLog[];
  flights: DepartureGroupFlight[];
  accommodations: DepartureGroupAccommodation[];
  transports: DepartureGroupTransport[];
  serviceAddons: ServiceAddon[];
  moveTargets: MoveTargetGroupOption[];
  role: StaffRole;
  canInvoice: boolean;
  overdueBookingIds: string[];
  campaignAttribution: BookingCampaignAttribution;
  campaignOptions: CampaignOption[];
  travellerRelationships: TravellerRelationship[];
  initialTab?: string;
}

/**
 * The booking's own screen. Reuses every dialog the Pilgrims & Bookings tab
 * already uses for mutations, and re-reads the route after each one.
 */
export default function BookingDetailView({
  booking,
  travellers,
  group,
  snapshot,
  activity,
  flights,
  accommodations,
  transports,
  serviceAddons,
  moveTargets,
  role,
  canInvoice,
  overdueBookingIds,
  campaignAttribution,
  campaignOptions,
  travellerRelationships,
  initialTab,
}: BookingDetailViewProps) {
  const td = useTranslations("bookings");
  const locale = useLocale();
  const say = useDataLabel();
  const router = useRouter();
  const can = useDepartureCapabilities(role);
  const currency = snapshot.currency || "LKR";
  const onChanged = () => router.refresh();

  const tabs: BookingTabId[] = [
    "overview",
    "travellers",
    ...(can.viewFinance ? (["charges", "payments"] as BookingTabId[]) : []),
    "documents",
    "activity",
    "ai-analysis",
  ];

  const [tab, setTab] = useState<BookingTabId>(
    tabs.includes(initialTab as BookingTabId) ? (initialTab as BookingTabId) : "overview",
  );
  // Kept in the address so coming back from a pilgrim lands on the same tab.
  const goToTab = (next: BookingTabId) => {
    setTab(next);
    window.history.replaceState(null, "", `${window.location.pathname}?tab=${next}`);
  };

  const [paymentOpen, setPaymentOpen] = useState(false);
  const [moveOpen, setMoveOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [invoiceOpen, setInvoiceOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [reminder, setReminder] = useState<ReminderKind | null>(null);

  const isOverdue = overdueBookingIds.includes(booking.id);

  const descriptionContext: ChargeDescriptionContext = {
    accommodations,
    flights,
    transports,
    addons: serviceAddons,
    itinerary: snapshot.itinerary,
  };

  const bookingActivity = activity.filter(
    (entry) =>
      entry.entityId === booking.id ||
      entry.message.includes(booking.bookingReference),
  );

  return (
    <div className="mx-auto flex w-full flex-col gap-8 pb-10">
      <div>
        <PageHeader
          title={td("bookingTitle", { reference: booking.bookingReference })}
          breadcrumb={[
            { title: say("Bookings"), link: "/bookings" },
            { title: group.groupName, link: `/departure-groups/${group.id}?tab=pilgrims` },
            { title: booking.bookingReference, link: `/bookings/${booking.id}` },
          ]}
          subTitle={
            <>
              {booking.primaryContactName} ·{" "}
              <span className="inline-flex items-center gap-1 tabular-nums">
                <Phone className={UI_ICON.xs} />
                {booking.primaryContactPhone}
              </span>
            </>
          }
          action={
            <div className="flex items-center gap-3">
              {can.recordPayments && booking.outstandingBalance > 0 && (
                <Button onClick={() => setPaymentOpen(true)}>
                  <Wallet />{" "}{say("Record Payment")}
                </Button>
              )}
              <DropdownMenu>
                <DropdownMenuTrigger
                  render={
                    <Button variant="outline_without_border" aria-label={say("More booking actions")}>
                      <MoreVertical />
                    </Button>
                  }
                />
                <DropdownMenuContent align="end">
                {can.addBookings && (
                  <DropdownMenuItem onClick={() => setEditOpen(true)}>
                    <Pencil />{" "}{say("Edit Booking")}
                  </DropdownMenuItem>
                )}
                {can.sendGroupCommunications && (
                  <DropdownMenuItem onClick={() => setReminder("PAYMENT")}>
                    <MegaphoneIcon />{" "}{say("Draft reminder")}
                  </DropdownMenuItem>
                )}
                {canInvoice && (
                  <DropdownMenuItem onClick={() => setInvoiceOpen(true)}>
                    <FileText />{" "}{say("Generate Invoice")}
                  </DropdownMenuItem>
                )}
                {can.editGroupDetails && (
                  <DropdownMenuItem onClick={() => setMoveOpen(true)}>
                    <ArrowRightLeft />{" "}{say("Move to Another Group")}
                  </DropdownMenuItem>
                )}
                {can.cancelBookings && (
                  <DropdownMenuItem
                    variant="destructive"
                    onClick={() => setCancelOpen(true)}
                  >
                    <Ban />{" "}{say("Cancel Booking")}
                  </DropdownMenuItem>
                )}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          }
        />

        <div className="mt-5 flex flex-wrap items-center justify-between gap-4">
          <div className={UI_ROW.actions}>
            <BookingStatusBadge value={booking.bookingStatus} />
            {isOverdue && (
              <Badge variant="destructive" className="gap-1">
                <TriangleAlert className={UI_ICON.xs} />{" "}{say("Overdue")}
              </Badge>
            )}
          </div>
          <div className={`${UI_TEXT.bodyMuted} flex flex-wrap items-center gap-x-5 gap-y-1`}>
            <span className={UI_ROW.icon}>
              <CalendarDays className={UI_ICON.sm} />
              {group.groupName} · {td("departs", { date: formatDate(group.departureDate, locale) })}
            </span>
            <span className={UI_ROW.icon}>
              <Users className={UI_ICON.sm} />
              {td("travellerCount", { count: booking.travellerCount })} ·{" "}
              {td("occupancy", { room: say(ROOM_TYPE_LABELS[booking.roomOccupancyPreference]) })}
            </span>
          </div>
        </div>
      </div>

      <Tabs value={tab} onValueChange={(v) => goToTab(v as BookingTabId)}>
        <TabsList mdShadow className="w-full">
          {tabs.map((id) => (
            <TabsTrigger key={id} value={id}>
              {say(TAB_LABELS[id])}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      <div>
        {tab === "overview" && (
          <BookingOverviewTab
            booking={booking}
            group={group}
            currency={currency}
            campaignAttribution={campaignAttribution}
            campaignOptions={campaignOptions}
            can={can}
            onChanged={onChanged}
          />
        )}
        {tab === "travellers" && (
          <BookingTravellersTab
            booking={booking}
            travellers={travellers}
            group={group}
            travellerRelationships={travellerRelationships}
            can={can}
            onChanged={onChanged}
          />
        )}
        {tab === "charges" && can.viewFinance && (
          <BookingChargesTab
            travellers={travellers}
            currency={currency}
            descriptionContext={descriptionContext}
          />
        )}
        {tab === "payments" && can.viewFinance && (
          <BookingPaymentsTab booking={booking} currency={currency} />
        )}
        {tab === "documents" && <BookingDocumentsTab travellers={travellers} />}
        {tab === "activity" && <BookingActivityTab entries={bookingActivity} />}
        {tab === "ai-analysis" && (
        <BookingAiAnalysisTab
          bookingId={booking.id}
          outstandingBalance={booking.outstandingBalance}
          nextDueAt={booking.nextDueAt}
          primaryContactName={booking.primaryContactName}
          primaryContactPhone={booking.primaryContactPhone}
          departureDate={group.departureDate}
          travellers={travellers.map((t) => ({
            fullName: t.fullName,
            passportNumber: t.passportNumber,
            visaStatus: t.visaStatus,
            roomAssignmentStatus: t.roomAssignmentStatus,
            flightStatus: t.flightStatus,
          }))}
        />
        )}
      </div>

      {/* Mutation dialogs — same components the Pilgrims & Bookings tab uses. */}
      <RecordPaymentDialog
        booking={booking}
        currency={currency}
        open={paymentOpen}
        onClose={() => setPaymentOpen(false)}
          onSaved={onChanged}
      />

      {can.editGroupDetails && (
        <MoveBookingDialog
          booking={booking}
          travellers={travellers}
          targets={moveTargets}
          role={role}
          open={moveOpen}
          onClose={() => setMoveOpen(false)}
          onSaved={onChanged}
        />
      )}

      {can.sendGroupCommunications && (
        <SendReminderDialog
          kind={reminder}
          booking={booking}
          travellers={travellers}
          group={group}
          activity={activity}
          role={role}
          currency={currency}
          open={reminder !== null}
          onClose={() => setReminder(null)}
          onSaved={onChanged}
        />
      )}

      {can.addBookings && (
        <EditBookingDialog
          booking={booking}
          open={editOpen}
          onClose={() => setEditOpen(false)}
          onSaved={onChanged}
        />
      )}

      {can.cancelBookings && (
        <CancelBookingDialog
          booking={booking}
          travellers={travellers}
          role={role}
          currency={currency}
          open={cancelOpen}
          onClose={() => setCancelOpen(false)}
          onSaved={onChanged}
        />
      )}

      {canInvoice && (
        <InvoicePreviewDialog
          booking={booking}
          travellers={travellers}
          group={group}
          role={role}
          currency={currency}
          open={invoiceOpen}
          onClose={() => setInvoiceOpen(false)}
          onSaved={onChanged}
          accommodations={accommodations}
          flights={flights}
          transports={transports}
          serviceAddons={serviceAddons}
          itinerary={snapshot.itinerary}
        />
      )}
    </div>
  );
}
