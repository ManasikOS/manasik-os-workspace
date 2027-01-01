"use client";

import { useTranslations } from "next-intl";
import { useDataLabel } from "@/lib/i18n/use-data-label";
import { useMemo, useState, useTransition, useEffect, useRef } from "react";
import {
  ArrowRightLeft,
  ArrowUpFromLine,
  Ban,
  Download,
  Eraser,
  FileText,
  Loader2,
  MegaphoneIcon,
  MoreHorizontal,
  Pencil,
  Printer,
  TimerOff,
  Wallet,
  Wrench,
} from "lucide-react";

import { useDepartureCapabilities } from "@/app/(main)/departure-groups/capabilities-context";
import { DataTable } from "@/components/data-table/data-table";
import { FilterMenu } from "@/components/data-table/filter-menu";
import { ALL_FILTER_VALUE } from "@/components/data-table/filter-select";
import {
  BOOKING_STATUS_LABELS,
  PAYMENT_STATUS_LABELS,
  ROOM_TYPE_LABELS,
  SEAT_STATUS_LABELS,
  VISA_STATUS_LABELS,
} from "../../../utils";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { toast } from "@/components/ui/toast";
import {
  CONTEXT_MENU_SLOTS,
  type MenuSlots,
} from "../../../components/groups-table/group-action-menu-items";
import { DROPDOWN_SLOTS } from "../../../components/groups-table/groups-columns";
import { useProgressRouter as useRouter } from "@/hooks/use-progress-router";
import type { StaffRole } from "@/lib/access/departure-groups-access";
import { capabilitiesForFinance } from "@/lib/access/finance-access";

import { releaseExpiredHoldsAction } from "../../../actions";
import {
  downloadBinaryFile,
  downloadTextFile,
  timestampedFilename,
} from "../../../csv";
import { manifestToCsv, manifestToMatrix } from "../../../manifest";
import type {
  DepartureGroupAccommodation,
  DepartureGroupBooking,
  DepartureGroupFlight,
  DepartureGroupListItem,
  DepartureGroupManifestRow,
  DepartureGroupPackageSnapshot,
  DepartureGroupPricing,
  DepartureGroupTransport,
  GroupActivityLog,
  MoveTargetGroupOption,
  ServiceAddon,
  SeatHoldSweepStatus,
} from "../../../types";
import { matrixToXlsx, XLSX_MIME } from "../../../xlsx";
import {
  buildDepartureBookingColumns,
  buildDeparturePilgrimColumns,
  DepartureCustomisationCountBadge,
} from "./pilgrims-bookings-columns";
import {
  MealPlanPopover,
  RoomPreferencePopover,
} from "./booking-quick-changes";
import MountWhenOpened from "../../../components/mount-when-opened";
import { type ReminderKind } from "../send-reminder-dialog";
import type { RoomChangeDraft } from "../change-room-preference-dialog";
import { lazyDialog } from "@/lib/lazy-dialog";
import { useRemembered } from "@/lib/session-memory";
import { UI_ROW, UI_STACK } from "@/design-tokens";
import { cn } from "@/lib/utils";
import { TONE_CLASS } from "@/lib/ui/tone";

const loadCancelBookingDialog = () => import("../cancel-booking-dialog");
const CancelBookingDialog = lazyDialog(loadCancelBookingDialog);
const loadCustomiseTravellerDialog = () =>
  import("../customisation/dialogs/customise-traveller-dialog");
const CustomiseTravellerDialog = lazyDialog(loadCustomiseTravellerDialog);
const loadEraseTravellerDataDialog = () =>
  import("../erase-traveller-data-dialog");
const EraseTravellerDataDialog = lazyDialog(loadEraseTravellerDataDialog);
const loadEditBookingDialog = () => import("../edit-booking-dialog");
const EditBookingDialog = lazyDialog(loadEditBookingDialog);
const loadImportPilgrimsDialog = () => import("../import-pilgrims-dialog");
const ImportPilgrimsDialog = lazyDialog(loadImportPilgrimsDialog);
const loadInvoicePreviewDialog = () => import("../invoice-preview-dialog");
const InvoicePreviewDialog = lazyDialog(loadInvoicePreviewDialog);
const loadMoveBookingDialog = () => import("../move-booking-dialog");
const MoveBookingDialog = lazyDialog(loadMoveBookingDialog);
const loadPilgrimCustomisationDrawer = () =>
  import("../pilgrim-customisation-drawer");
const PilgrimCustomisationDrawer = lazyDialog(loadPilgrimCustomisationDrawer);
const loadRecordPaymentDialog = () => import("../record-payment-dialog");
const RecordPaymentDialog = lazyDialog(loadRecordPaymentDialog);
import SeatHoldPanel from "../seat-hold-panel";
import WaitlistPromotionDialog from "../waitlist-promotion-dialog";
const loadSendReminderDialog = () => import("../send-reminder-dialog");
const SendReminderDialog = lazyDialog(loadSendReminderDialog);

const NO_BOOKING_FILTERS = {
  status: ALL_FILTER_VALUE,
  room: ALL_FILTER_VALUE,
  balance: ALL_FILTER_VALUE,
};

const NO_PILGRIM_FILTERS = {
  payment: ALL_FILTER_VALUE,
  documents: ALL_FILTER_VALUE,
  visa: ALL_FILTER_VALUE,
  room: ALL_FILTER_VALUE,
  seat: ALL_FILTER_VALUE,
};

const toOptions = (labels: Record<string, string>, say: (text: string) => string = (text) => text) =>
  Object.entries(labels).map(([value, label]) => ({ value, label: say(label) }));

const PILGRIM_FILTER_GROUPS = [
  {
    key: "payment",
    label: "Payment",
    options: toOptions(PAYMENT_STATUS_LABELS),
  },
  {
    key: "documents",
    label: "Documents",
    options: toOptions({ COMPLETE: "Complete", INCOMPLETE: "Incomplete" }),
  },
  { key: "visa", label: "Visa", options: toOptions(VISA_STATUS_LABELS) },
  {
    key: "room",
    label: "Room",
    options: toOptions({ ASSIGNED: "Assigned", UNASSIGNED: "Unassigned" }),
  },
  { key: "seat", label: "Seat", options: toOptions(SEAT_STATUS_LABELS) },
] as const;

interface PilgrimsBookingsTabProps {
  deviationIds?: string[];
  manifest: DepartureGroupManifestRow[];
  bookings: DepartureGroupBooking[];
  group: DepartureGroupListItem;
  snapshot: DepartureGroupPackageSnapshot;
  pricing: DepartureGroupPricing;
  moveTargets: MoveTargetGroupOption[];
  activity: GroupActivityLog[];
  role: StaffRole;
  flights: DepartureGroupFlight[];
  accommodations: DepartureGroupAccommodation[];
  transports: DepartureGroupTransport[];
  serviceAddons: ServiceAddon[];
  seatHoldSweep: SeatHoldSweepStatus;
}

const PilgrimsBookingsTab = ({
  deviationIds,
  manifest,
  bookings,
  group,
  snapshot,
  pricing,
  moveTargets,
  activity,
  role,
  flights,
  accommodations,
  transports,
  serviceAddons,
  seatHoldSweep,
}: PilgrimsBookingsTabProps) => {
  const td = useTranslations("detail");
  const say = useDataLabel();
  const can = useDepartureCapabilities(role);
  const canInvoice = capabilitiesForFinance(role).createInvoices;
  const router = useRouter();
  const [isSeatPending, startSeatTransition] = useTransition();
  const [search, setSearch] = useRemembered(`${group.id}:pilgrims:search`, "");
  const [filters, setFilters] = useRemembered(
    `${group.id}:pilgrims:filters`,
    NO_PILGRIM_FILTERS,
  );
  const [bookingSearch, setBookingSearch] = useRemembered(
    `${group.id}:bookings:search`,
    "",
  );
  const [paymentBookingId, setPaymentBookingId] = useState<string | null>(null);
  const [moveBookingId, setMoveBookingId] = useState<string | null>(null);
  const [roomDraft, setRoomDraft] = useState<RoomChangeDraft>();
  const [customiseTravellerId, setCustomiseTravellerId] = useState<
    string | null
  >(null);
  const [reviewCustomisationsId, setReviewCustomisationsId] = useState<
    string | null
  >(null);
  const [reminder, setReminder] = useState<{
    bookingId: string;
    kind: ReminderKind;
  } | null>(null);
  const [cancelBookingId, setCancelBookingId] = useState<string | null>(null);
  const [eraseTraveller, setEraseTraveller] = useState<{
    id: string;
    fullName: string;
  } | null>(null);
  const [invoiceBookingId, setInvoiceBookingId] = useState<string | null>(null);
  const [editBookingId, setEditBookingId] = useState<string | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [waitlistOpen, setWaitlistOpen] = useState(false);
  const [bookingFilters, setBookingFilters] = useRemembered(
    `${group.id}:bookings:filters`,
    NO_BOOKING_FILTERS,
  );
  const [mountedAt] = useState(() => Date.now());

  const bookingsById = useMemo(
    () => new Map(bookings.map((booking) => [booking.id, booking])),
    [bookings],
  );
  const travellersByBooking = useMemo(() => {
    const result = new Map<string, DepartureGroupManifestRow[]>();
    for (const pilgrim of manifest) {
      const travellers = result.get(pilgrim.bookingId);
      if (travellers) travellers.push(pilgrim);
      else result.set(pilgrim.bookingId, [pilgrim]);
    }
    return result;
  }, [manifest]);
  const bookingOf = (id: string | null) =>
    id ? (bookingsById.get(id) ?? null) : null;
  const travellersOf = (id: string | null) =>
    id ? (travellersByBooking.get(id) ?? []) : [];

  const affectedDeviations = useMemo(
    () => (deviationIds ? new Set(deviationIds) : null),
    [deviationIds],
  );
  const visibleTravellers = useMemo(
    () =>
      affectedDeviations
        ? manifest.filter((pilgrim) =>
            pilgrim.deviations.some((deviation) =>
              affectedDeviations.has(deviation.id),
            ),
          )
        : manifest,
    [affectedDeviations, manifest],
  );
  const selectedTraveller = manifest.find(
    (pilgrim) => pilgrim.id === reviewCustomisationsId,
  );

  const rows = useMemo(() => {
    const needle = search.trim().toLowerCase();
    const is = (filter: string, value: string) =>
      filter === ALL_FILTER_VALUE || filter === value;
    return visibleTravellers.filter(
      (pilgrim) =>
        is(filters.payment, pilgrim.paymentStatus) &&
        is(
          filters.documents,
          pilgrim.documentsCompleted >= pilgrim.documentsRequired
            ? "COMPLETE"
            : "INCOMPLETE",
        ) &&
        is(filters.visa, pilgrim.visaStatus) &&
        is(
          filters.room,
          pilgrim.roomAssignmentStatus === "UNASSIGNED"
            ? "UNASSIGNED"
            : "ASSIGNED",
        ) &&
        is(filters.seat, pilgrim.seatStatus) &&
        (!needle ||
          [
            pilgrim.fullName,
            pilgrim.bookingReference,
            pilgrim.bookingLabel,
            pilgrim.phone ?? "",
          ]
            .join(" ")
            .toLowerCase()
            .includes(needle)),
    );
  }, [visibleTravellers, search, filters]);
  const bookingRows = useMemo(() => {
    const needle = bookingSearch.trim().toLowerCase();
    const bookingIds =
      affectedDeviations &&
      new Set(visibleTravellers.map((pilgrim) => pilgrim.bookingId));
    const is = (filter: string, value: string) =>
      filter === ALL_FILTER_VALUE || filter === value;
    return bookings.filter(
      (booking) =>
        (!bookingIds || bookingIds.has(booking.id)) &&
        is(bookingFilters.status, booking.bookingStatus) &&
        is(bookingFilters.room, booking.roomOccupancyPreference) &&
        // The balance filter is only offered to someone who can see money.
        (!can.viewFinance ||
          is(
            bookingFilters.balance,
            booking.outstandingBalance > 0 ? "OUTSTANDING" : "SETTLED",
          )) &&
        (!needle ||
          [
            booking.bookingReference,
            booking.primaryContactName,
            booking.primaryContactPhone,
          ]
            .join(" ")
            .toLowerCase()
            .includes(needle)),
    );
  }, [
    affectedDeviations,
    bookingFilters,
    bookingSearch,
    bookings,
    can.viewFinance,
    visibleTravellers,
  ]);
  const waitlisted = bookings.filter(
    (booking) => booking.bookingStatus === "WAITLIST",
  );
  const expiredHolds = bookings.filter(
    (booking) =>
      booking.bookingStatus === "HELD" &&
      booking.seatHoldExpiresAt !== null &&
      Date.parse(booking.seatHoldExpiresAt) < mountedAt &&
      booking.amountPaid <= 0,
  ).length;

  const openBooking = (bookingId: string) =>
    router.push(`/bookings/${bookingId}`);
  const openIdCardStudio = (pilgrimId: string) =>
    router.push(`/departure-groups/${group.id}/pilgrims/${pilgrimId}/id-card`);
  const releaseHolds = () =>
    startSeatTransition(async () => {
      const result = await releaseExpiredHoldsAction({
        departureGroupId: group.id,
      });
      if (!result.ok)
        return void toast.add({
          title: say("Could not release holds"),
          description: result.error,
        });
      toast.add({
        title: say("Expired holds released"),
        description: td("seatsReturned", { count: result.releasedSeats }),
      });
    });
  const exportManifest = (format: "csv" | "xlsx") => {
    if (!rows.length)
      return void toast.add({
        title: say("Nothing to export"),
        description: search.trim()
          ? say("No pilgrims match the current search.")
          : say("This group has no pilgrims yet."),
      });
    const prefix = `${group.groupCode}-manifest`;
    if (format === "xlsx")
      downloadBinaryFile(
        timestampedFilename(prefix, "xlsx"),
        matrixToXlsx(manifestToMatrix(rows, bookings, can), "Manifest"),
        XLSX_MIME,
      );
    else
      downloadTextFile(
        timestampedFilename(prefix),
        manifestToCsv(rows, bookings, can),
      );
    toast.add({
      title: say("Export ready"),
      description: td("pilgrimsExported", { count: rows.length, format: format === "xlsx" ? say("Excel") : "CSV" }),
    });
  };

  // One item list per row type, rendered by both the last-column dropdown and
  // the row's right-click context menu so the two can never drift apart.
  const renderPilgrimMenuItems = (
    pilgrim: DepartureGroupManifestRow,
    { MenuItem, MenuSeparator }: MenuSlots,
  ) => (
    <>
      <MenuItem onClick={() => openBooking(pilgrim.bookingId)}>
        <FileText />{" "}{say("Open Booking")}
      </MenuItem>
      {can.viewSensitiveTravellerData && (
        <MenuItem onClick={() => openIdCardStudio(pilgrim.id)}>
          <Printer />{" "}{say("ID Card")}
        </MenuItem>
      )}
      {pilgrim.hasCustomisations &&
        (can.manageTravellerCustomisations || can.approveDiscounts) && (
          <MenuItem onClick={() => setReviewCustomisationsId(pilgrim.id)}>
            <Wrench />{" "}{say("Review Customisations")}
          </MenuItem>
        )}
      {can.manageTravellerCustomisations && (
        <MenuItem onClick={() => setCustomiseTravellerId(pilgrim.id)}>
          <Wrench />{" "}{say("Customise Traveller")}
        </MenuItem>
      )}
      {can.recordPayments && (
        <MenuItem onClick={() => setPaymentBookingId(pilgrim.bookingId)}>
          <Wallet />{" "}{say("Record Deposit")}
        </MenuItem>
      )}
      {can.addBookings && (
        <MenuItem onClick={() => setEditBookingId(pilgrim.bookingId)}>
          <Pencil />{" "}{say("Edit Booking")}
        </MenuItem>
      )}
      {can.editGroupDetails && (
        <MenuItem onClick={() => setMoveBookingId(pilgrim.bookingId)}>
          <ArrowRightLeft />{" "}{say("Move to Another Group")}
        </MenuItem>
      )}
      {can.eraseTravellerData && (
        <MenuItem
          variant="destructive"
          onClick={() =>
            setEraseTraveller({ id: pilgrim.id, fullName: pilgrim.fullName })
          }
        >
          <Eraser />{" "}{say("Erase Sensitive Details")}
        </MenuItem>
      )}
      <MenuSeparator />
      {can.sendGroupCommunications && (
        <MenuItem
          onClick={() =>
            setReminder({ bookingId: pilgrim.bookingId, kind: "PAYMENT" })
          }
        >
          <MegaphoneIcon />{" "}{say("Draft payment reminder")}
        </MenuItem>
      )}
      {can.sendGroupCommunications && (
        <MenuItem
          onClick={() =>
            setReminder({ bookingId: pilgrim.bookingId, kind: "DOCUMENT" })
          }
        >
          <MegaphoneIcon />{" "}{say("Draft document reminder")}
        </MenuItem>
      )}
      {can.cancelBookings && (
        <MenuItem
          variant="destructive"
          onClick={() => setCancelBookingId(pilgrim.bookingId)}
        >
          <Ban />{" "}{say("Cancel Booking")}
        </MenuItem>
      )}
    </>
  );
  const renderBookingMenuItems = (
    booking: DepartureGroupBooking,
    { MenuItem }: MenuSlots,
  ) => (
    <>
      <MenuItem onClick={() => openBooking(booking.id)}>
        <FileText />{" "}{say("Open Booking")}
      </MenuItem>
      {can.addBookings && booking.bookingStatus !== "CANCELLED" && (
        <MenuItem onClick={() => setEditBookingId(booking.id)}>
          <Pencil />{" "}{say("Edit Booking")}
        </MenuItem>
      )}
      {can.recordPayments && booking.bookingStatus !== "CANCELLED" && (
        <MenuItem onClick={() => setPaymentBookingId(booking.id)}>
          <Wallet />{" "}{say("Record Payment")}
        </MenuItem>
      )}
      {canInvoice && booking.bookingStatus !== "CANCELLED" && (
        <MenuItem onClick={() => setInvoiceBookingId(booking.id)}>
          <FileText />{" "}{say("Generate Invoice")}
        </MenuItem>
      )}
      {can.cancelBookings && booking.bookingStatus !== "CANCELLED" && (
        <MenuItem
          variant="destructive"
          onClick={() => setCancelBookingId(booking.id)}
        >
          <Ban />{" "}{say("Cancel Booking")}
        </MenuItem>
      )}
    </>
  );

  const pilgrimActions = (pilgrim: DepartureGroupManifestRow) => (
    <DropdownMenu>
      <DropdownMenuTrigger
        onClick={(event) => event.stopPropagation()}
        render={
          <Button
            variant="ghost"
            size="icon"
            aria-label={td("actionsFor", { name: pilgrim.fullName })}
          >
            <MoreHorizontal />
          </Button>
        }
      />
      <DropdownMenuContent
        align="end"
        onClick={(event) => event.stopPropagation()}
      >
        {renderPilgrimMenuItems(pilgrim, DROPDOWN_SLOTS)}
      </DropdownMenuContent>
    </DropdownMenu>
  );
  const bookingActions = (booking: DepartureGroupBooking) => (
    <div className={`${UI_ROW.tight} justify-end`}>
      {can.manageTravellerCustomisations &&
        booking.bookingStatus !== "CANCELLED" && (
          <MealPlanPopover
            booking={booking}
            travellers={travellersOf(booking.id)}
            departureGroupId={group.id}
            accommodations={accommodations}
          />
        )}
      <DropdownMenu>
        <DropdownMenuTrigger
          onClick={(event) => event.stopPropagation()}
          render={
            <Button
              variant="ghost"
              size="icon"
              aria-label={td("actionsForBooking", { reference: booking.bookingReference })}
            >
              <MoreHorizontal />
            </Button>
          }
        />
        <DropdownMenuContent
          align="end"
          onClick={(event) => event.stopPropagation()}
        >
          {renderBookingMenuItems(booking, DROPDOWN_SLOTS)}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );

  const pilgrimColumns = buildDeparturePilgrimColumns({ say,
    showPricing: can.viewPilgrimPricing,
    renderActions: pilgrimActions,
    renderCustomisations: (pilgrim) => {
      const affected = affectedDeviations
        ? pilgrim.deviations.filter((deviation) =>
            affectedDeviations.has(deviation.id),
          )
        : null;
      const label = affected ? (
        affected.map((deviation) => deviation.summary).join(" · ")
      ) : (
        <DepartureCustomisationCountBadge pilgrim={pilgrim} />
      );
      return can.manageTravellerCustomisations || can.approveDiscounts ? (
        <button
          type="button"
          className="rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          onClick={(event) => {
            event.stopPropagation();
            setReviewCustomisationsId(pilgrim.id);
          }}
          aria-label={td("reviewFor", { name: pilgrim.fullName })}
        >
          {label}
        </button>
      ) : (
        label
      );
    },
  });
  const [roomSaved, setRoomSaved] = useState<{
    bookingId: string;
    message: string;
  } | null>(null);
  const onRoomSaved = (bookingId: string, message: string) =>
    setRoomSaved({ bookingId, message });
  const roomSavedRef = useRef<HTMLParagraphElement>(null);
  // Back to the row that changed, or to the message if it left this view. The
  // table redraws as the saved data arrives, which drops focus, so it is put
  // back for a short while, and only when nothing else has taken it.
  useEffect(() => {
    if (!roomSaved) return;
    const until = Date.now() + 3000;
    const timer = setInterval(() => {
      if (Date.now() > until) clearInterval(timer);
      const focused = document.activeElement;
      if (focused && focused !== document.body) return;
      const control = [
        ...document.querySelectorAll<HTMLElement>(
          `[data-room-booking="${roomSaved.bookingId}"]`,
        ),
      ].find((element) => element.offsetParent !== null);
      (control ?? roomSavedRef.current)?.focus();
    }, 200);
    return () => clearInterval(timer);
  }, [roomSaved]);

  // The full sheet is per traveller; any one of the booking's opens its form.
  const reviewRoomChange = (bookingId: string) => {
    const traveller = manifest.find(
      (row) => row.bookingId === bookingId && row.seatStatus !== "CANCELLED",
    );
    if (!traveller) return undefined;
    return (draft: RoomChangeDraft) => {
      setRoomDraft(draft);
      setCustomiseTravellerId(traveller.id);
    };
  };

  const bookingColumns = buildDepartureBookingColumns({ say,
    showFinance: can.viewFinance,
    renderActions: bookingActions,
    renderOccupancy: can.manageRooming
      ? (booking) =>
          booking.bookingStatus === "CANCELLED" ? undefined : (
            <RoomPreferencePopover
              booking={booking}
              travellers={travellersOf(booking.id)}
              pricing={pricing}
              role={role}
              onReviewFullImpact={reviewRoomChange(booking.id)}
              onSaved={onRoomSaved}
            />
          )
      : undefined,
  });

  return (
    <div className={UI_STACK.page}>
      <DataTable
        header={{
          title: say("Pilgrims"),
          actions: [
            can.exportReports && {
              label: say("Export Manifest"),
              icon: <Download />,
              variant: "outline_without_border",
              items: [
                {
                  label: say("Excel (.xlsx)"),
                  onSelect: () => exportManifest("xlsx"),
                },
                { label: say("CSV (.csv)"), onSelect: () => exportManifest("csv") },
              ],
            },
          ],
        }}
        columns={pilgrimColumns}
        data={rows}
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder={say("Search pilgrim, booking reference, family...")}
        toolbar={
          <FilterMenu
            groups={PILGRIM_FILTER_GROUPS.map((entry) => ({
              ...entry,
              label: say(entry.label),
              options: entry.options.map((option) => ({ ...option, label: say(option.label) })),
              value: filters[entry.key],
            }))}
            onChange={(key, value) => setFilters({ ...filters, [key]: value })}
            onClear={() => setFilters(NO_PILGRIM_FILTERS)}
          />
        }
        resetPageToken={Object.values(filters).join("|")}
        emptyMessage={
          manifest.length
            ? say("No pilgrims match this search or filter.")
            : say("No pilgrims yet. Bookings added to this group will appear here.")
        }
        onRowClick={(pilgrim) => openBooking(pilgrim.bookingId)}
        getRowId={(pilgrim) => pilgrim.id}
        memoryKey={`${group.id}:pilgrims`}
        rowsAreButtons
        rowAriaLabel={(pilgrim) =>
          td("openBookingFor", { reference: pilgrim.bookingReference, name: pilgrim.fullName })
        }
        contextMenuContents={(pilgrim) =>
          renderPilgrimMenuItems(pilgrim, CONTEXT_MENU_SLOTS)
        }
      />

      <SeatHoldPanel
        bookings={bookings}
        sweep={seatHoldSweep}
        now={mountedAt}
      />

      {roomSaved && (
        <p
          ref={roomSavedRef}
          role="status"
          tabIndex={-1}
          className={cn(
            "mx-4 rounded-sm px-3 py-2 text-xs",
            TONE_CLASS.success,
          )}
        >
          {roomSaved.message}
        </p>
      )}
      <DataTable
        header={{
          title: say("Bookings"),
          meta: td("bookings", { count: bookings.length }),
          actions: [
            can.addBookings &&
              expiredHolds > 0 && {
                label: td("releaseHolds", { count: expiredHolds }),
                icon: isSeatPending ? (
                  <Loader2 className="animate-spin" />
                ) : (
                  <TimerOff />
                ),
                variant: "outline_without_border",
                size: "sm",
                disabled: isSeatPending,
                onSelect: releaseHolds,
              },
            can.addBookings &&
              waitlisted.length > 0 && {
                label: td("promoteWaitlist", { count: waitlisted.length }),
                icon: <ArrowUpFromLine />,
                variant: "secondary",
                size: "sm",
                onSelect: () => setWaitlistOpen(true),
              },
          ],
        }}
        toolbar={
          <FilterMenu<keyof typeof NO_BOOKING_FILTERS>
            groups={[
              {
                key: "status",
                label: say("Status"),
                value: bookingFilters.status,
                options: toOptions(BOOKING_STATUS_LABELS, say),
              },
              {
                key: "room",
                label: say("Room preference"),
                value: bookingFilters.room,
                options: toOptions(ROOM_TYPE_LABELS, say),
              },
              ...(can.viewFinance
                ? [
                    {
                      key: "balance" as const,
                      label: say("Balance"),
                      value: bookingFilters.balance,
                      options: toOptions({
                        OUTSTANDING: say("Outstanding"),
                        SETTLED: say("Settled"),
                      }),
                    },
                  ]
                : []),
            ]}
            onChange={(key, value) =>
              setBookingFilters({ ...bookingFilters, [key]: value })
            }
            onClear={() => setBookingFilters(NO_BOOKING_FILTERS)}
          />
        }
        resetPageToken={Object.values(bookingFilters).join("|")}
        columns={bookingColumns}
        data={bookingRows}
        search={bookingSearch}
        onSearchChange={setBookingSearch}
        searchPlaceholder={say("Search booking reference or primary contact...")}
        emptyMessage={
          bookings.length
            ? say("No bookings match this search or filter.")
            : say("No bookings yet.")
        }
        onRowClick={(booking) => openBooking(booking.id)}
        getRowId={(booking) => booking.id}
        memoryKey={`${group.id}:bookings`}
        rowsAreButtons
        rowAriaLabel={(booking) => td("openBooking", { reference: booking.bookingReference })}
        contextMenuContents={(booking) =>
          renderBookingMenuItems(booking, CONTEXT_MENU_SLOTS)
        }
      />

      <MountWhenOpened open={paymentBookingId !== null}>
        <RecordPaymentDialog
          booking={bookingOf(paymentBookingId)}
          currency={snapshot.currency || "LKR"}
          open={paymentBookingId !== null}
          onClose={() => setPaymentBookingId(null)}
        />
      </MountWhenOpened>
      {(can.manageTravellerCustomisations || can.approveDiscounts) && (
        <MountWhenOpened open={reviewCustomisationsId !== null}>
          <PilgrimCustomisationDrawer
            row={
              selectedTraveller
                ? {
                    ...selectedTraveller,
                    deviations: affectedDeviations
                      ? selectedTraveller.deviations.filter((deviation) =>
                          affectedDeviations.has(deviation.id),
                        )
                      : selectedTraveller.deviations,
                  }
                : null
            }
            // The impact summary covers every change, even when a blocker narrows the list above.
            allDeviations={selectedTraveller?.deviations}
            departureGroupId={group.id}
            open={reviewCustomisationsId !== null}
            onClose={() => setReviewCustomisationsId(null)}
            flights={flights}
            accommodations={accommodations}
            transports={transports}
            itinerary={snapshot.itinerary}
            groupTravellers={manifest.map((pilgrim) => ({
              id: pilgrim.id,
              name: pilgrim.fullName,
            }))}
            addons={serviceAddons}
            role={role}
          />
        </MountWhenOpened>
      )}
      {can.manageTravellerCustomisations && (
        <MountWhenOpened open={customiseTravellerId !== null}>
          <CustomiseTravellerDialog
            row={
              manifest.find((pilgrim) => pilgrim.id === customiseTravellerId) ??
              null
            }
            departureGroupId={group.id}
            open={customiseTravellerId !== null}
            onClose={() => {
              setCustomiseTravellerId(null);
              setRoomDraft(undefined);
            }}
            roomDraft={roomDraft}
            onRoomSaved={onRoomSaved}
            flights={flights}
            accommodations={accommodations}
            transports={transports}
            itinerary={snapshot.itinerary}
            groupTravellers={manifest.map((pilgrim) => ({
              id: pilgrim.id,
              name: pilgrim.fullName,
            }))}
            addons={serviceAddons}
            bookings={bookings}
            manifest={manifest}
            pricing={pricing}
            role={role}
          />
        </MountWhenOpened>
      )}
      {can.editGroupDetails && (
        <MountWhenOpened open={moveBookingId !== null}>
          <MoveBookingDialog
            booking={bookingOf(moveBookingId)}
            travellers={travellersOf(moveBookingId)}
            targets={moveTargets}
            role={role}
            open={moveBookingId !== null}
            onClose={() => setMoveBookingId(null)}
          />
        </MountWhenOpened>
      )}
      {can.sendGroupCommunications && (
        <MountWhenOpened open={reminder !== null}>
          <SendReminderDialog
            kind={reminder?.kind ?? null}
            booking={bookingOf(reminder?.bookingId ?? null)}
            travellers={travellersOf(reminder?.bookingId ?? null)}
            group={group}
            activity={activity}
            role={role}
            currency={snapshot.currency || "LKR"}
            open={reminder !== null}
            onClose={() => setReminder(null)}
          />
        </MountWhenOpened>
      )}
      {can.addBookings && (
        <MountWhenOpened open={waitlistOpen}>
          <WaitlistPromotionDialog
            groupId={group.id}
            bookings={bookings}
            availableSeats={group.availableSeats}
            open={waitlistOpen}
            onClose={() => setWaitlistOpen(false)}
          />
        </MountWhenOpened>
      )}
      {can.addBookings && (
        <MountWhenOpened open={importOpen}>
          <ImportPilgrimsDialog
            open={importOpen}
            onOpenChange={setImportOpen}
            group={group}
            pricing={pricing}
            existingBookingCount={bookings.length}
          />
        </MountWhenOpened>
      )}
      {can.addBookings && (
        <MountWhenOpened open={editBookingId !== null}>
          <EditBookingDialog
            booking={bookingOf(editBookingId)}
            open={editBookingId !== null}
            onClose={() => setEditBookingId(null)}
          />
        </MountWhenOpened>
      )}
      {can.eraseTravellerData && (
        <MountWhenOpened open={eraseTraveller !== null}>
          <EraseTravellerDataDialog
            traveller={eraseTraveller}
            departureGroupId={group.id}
            open={eraseTraveller !== null}
            onClose={() => setEraseTraveller(null)}
          />
        </MountWhenOpened>
      )}
      {can.addBookings && (
        <MountWhenOpened open={cancelBookingId !== null}>
          <CancelBookingDialog
            booking={bookingOf(cancelBookingId)}
            travellers={travellersOf(cancelBookingId)}
            role={role}
            currency={snapshot.currency || "LKR"}
            open={cancelBookingId !== null}
            onClose={() => setCancelBookingId(null)}
          />
        </MountWhenOpened>
      )}
      {canInvoice && (
        <MountWhenOpened open={invoiceBookingId !== null}>
          <InvoicePreviewDialog
            booking={bookingOf(invoiceBookingId)}
            travellers={travellersOf(invoiceBookingId)}
            group={group}
            role={role}
            currency={snapshot.currency || "LKR"}
            open={invoiceBookingId !== null}
            onClose={() => setInvoiceBookingId(null)}
            accommodations={accommodations}
            flights={flights}
            transports={transports}
            serviceAddons={serviceAddons}
            itinerary={snapshot.itinerary}
          />
        </MountWhenOpened>
      )}
    </div>
  );
};

export default PilgrimsBookingsTab;
