"use client";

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
import SectionHeading from "@/components/shared/section-heading";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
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

import {
  releaseExpiredHoldsAction,
} from "../../../actions";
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
import { UI_ROW, UI_STACK, UI_TEXT } from "@/design-tokens";
import { cn } from "@/lib/utils";
import { TONE_CLASS } from "@/lib/ui/tone";

const loadCancelBookingDialog = () =>
  import("../cancel-booking-dialog");
const CancelBookingDialog = lazyDialog(loadCancelBookingDialog);
const loadCustomiseTravellerDialog = () =>
  import("../customisation/dialogs/customise-traveller-dialog");
const CustomiseTravellerDialog = lazyDialog(loadCustomiseTravellerDialog);
const loadEraseTravellerDataDialog = () =>
  import("../erase-traveller-data-dialog");
const EraseTravellerDataDialog = lazyDialog(loadEraseTravellerDataDialog);
const loadEditBookingDialog = () =>
  import("../edit-booking-dialog");
const EditBookingDialog = lazyDialog(loadEditBookingDialog);
const loadImportPilgrimsDialog = () =>
  import("../import-pilgrims-dialog");
const ImportPilgrimsDialog = lazyDialog(loadImportPilgrimsDialog);
const loadInvoicePreviewDialog = () =>
  import("../invoice-preview-dialog");
const InvoicePreviewDialog = lazyDialog(loadInvoicePreviewDialog);
const loadMoveBookingDialog = () =>
  import("../move-booking-dialog");
const MoveBookingDialog = lazyDialog(loadMoveBookingDialog);
const loadPilgrimCustomisationDrawer = () =>
  import("../pilgrim-customisation-drawer");
const PilgrimCustomisationDrawer = lazyDialog(loadPilgrimCustomisationDrawer);
const loadRecordPaymentDialog = () =>
  import("../record-payment-dialog");
const RecordPaymentDialog = lazyDialog(loadRecordPaymentDialog);
import SeatHoldPanel from "../seat-hold-panel";
import WaitlistPromotionDialog from "../waitlist-promotion-dialog";
const loadSendReminderDialog = () =>
  import("../send-reminder-dialog");
const SendReminderDialog = lazyDialog(loadSendReminderDialog);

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
  const can = useDepartureCapabilities(role);
  const canInvoice = capabilitiesForFinance(role).createInvoices;
  const router = useRouter();
  const [isSeatPending, startSeatTransition] = useTransition();
  const [search, setSearch] = useRemembered(`${group.id}:pilgrims:search`, "");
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
    return needle
      ? visibleTravellers.filter((pilgrim) =>
          [
            pilgrim.fullName,
            pilgrim.bookingReference,
            pilgrim.bookingLabel,
            pilgrim.phone ?? "",
          ]
            .join(" ")
            .toLowerCase()
            .includes(needle),
        )
      : visibleTravellers;
  }, [visibleTravellers, search]);
  const bookingRows = useMemo(() => {
    const needle = bookingSearch.trim().toLowerCase();
    const bookingIds =
      affectedDeviations &&
      new Set(visibleTravellers.map((pilgrim) => pilgrim.bookingId));
    const visible = bookingIds
      ? bookings.filter((booking) => bookingIds.has(booking.id))
      : bookings;
    return needle
      ? visible.filter((booking) =>
          [
            booking.bookingReference,
            booking.primaryContactName,
            booking.primaryContactPhone,
          ]
            .join(" ")
            .toLowerCase()
            .includes(needle),
        )
      : visible;
  }, [affectedDeviations, bookingSearch, bookings, visibleTravellers]);
  const confirmedBookings = bookings.filter(
    (booking) => booking.bookingStatus === "CONFIRMED",
  ).length;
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

  const openBooking = (bookingId: string) => router.push(`/bookings/${bookingId}`);
  const openIdCardStudio = (pilgrimId: string) =>
    router.push(`/departure-groups/${group.id}/pilgrims/${pilgrimId}/id-card`);
  const releaseHolds = () =>
    startSeatTransition(async () => {
      const result = await releaseExpiredHoldsAction({
        departureGroupId: group.id,
      });
      if (!result.ok)
        return void toast.add({
          title: "Could not release holds",
          description: result.error,
        });
      toast.add({
        title: "Expired holds released",
        description: `${result.releasedSeats} seat${result.releasedSeats === 1 ? "" : "s"} returned to the group.`,
      });
    });
  const exportManifest = (format: "csv" | "xlsx") => {
    if (!rows.length)
      return void toast.add({
        title: "Nothing to export",
        description: search.trim()
          ? "No pilgrims match the current search."
          : "This group has no pilgrims yet.",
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
      title: "Export ready",
      description: `${rows.length}${rows.length === manifest.length ? "" : ` of ${manifest.length}`} pilgrim${rows.length === 1 ? "" : "s"} exported to ${format === "xlsx" ? "Excel" : "CSV"}.`,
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
        <FileText /> Open Booking
      </MenuItem>
      {can.viewSensitiveTravellerData && (
        <MenuItem onClick={() => openIdCardStudio(pilgrim.id)}>
          <Printer /> ID Card
        </MenuItem>
      )}
      {pilgrim.hasCustomisations &&
        (can.manageTravellerCustomisations || can.approveDiscounts) && (
          <MenuItem onClick={() => setReviewCustomisationsId(pilgrim.id)}>
            <Wrench /> Review Customisations
          </MenuItem>
        )}
      {can.manageTravellerCustomisations && (
        <MenuItem onClick={() => setCustomiseTravellerId(pilgrim.id)}>
          <Wrench /> Customise Traveller
        </MenuItem>
      )}
      {can.recordPayments && (
        <MenuItem onClick={() => setPaymentBookingId(pilgrim.bookingId)}>
          <Wallet /> Record Deposit
        </MenuItem>
      )}
      {can.addBookings && (
        <MenuItem onClick={() => setEditBookingId(pilgrim.bookingId)}>
          <Pencil /> Edit Booking
        </MenuItem>
      )}
      {can.editGroupDetails && (
        <MenuItem onClick={() => setMoveBookingId(pilgrim.bookingId)}>
          <ArrowRightLeft /> Move to Another Group
        </MenuItem>
      )}
      {can.eraseTravellerData && (
        <MenuItem
          variant="destructive"
          onClick={() =>
            setEraseTraveller({ id: pilgrim.id, fullName: pilgrim.fullName })
          }
        >
          <Eraser /> Erase Sensitive Details
        </MenuItem>
      )}
      <MenuSeparator />
      {can.sendGroupCommunications && (
        <MenuItem
          onClick={() =>
            setReminder({ bookingId: pilgrim.bookingId, kind: "PAYMENT" })
          }
        >
          <MegaphoneIcon /> Draft payment reminder
        </MenuItem>
      )}
      {can.sendGroupCommunications && (
        <MenuItem
          onClick={() =>
            setReminder({ bookingId: pilgrim.bookingId, kind: "DOCUMENT" })
          }
        >
          <MegaphoneIcon /> Draft document reminder
        </MenuItem>
      )}
      {can.cancelBookings && (
        <MenuItem
          variant="destructive"
          onClick={() => setCancelBookingId(pilgrim.bookingId)}
        >
          <Ban /> Cancel Booking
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
        <FileText /> Open Booking
      </MenuItem>
      {can.addBookings && booking.bookingStatus !== "CANCELLED" && (
        <MenuItem onClick={() => setEditBookingId(booking.id)}>
          <Pencil /> Edit Booking
        </MenuItem>
      )}
      {can.recordPayments && booking.bookingStatus !== "CANCELLED" && (
        <MenuItem onClick={() => setPaymentBookingId(booking.id)}>
          <Wallet /> Record Payment
        </MenuItem>
      )}
      {canInvoice && booking.bookingStatus !== "CANCELLED" && (
        <MenuItem onClick={() => setInvoiceBookingId(booking.id)}>
          <FileText /> Generate Invoice
        </MenuItem>
      )}
      {can.cancelBookings && booking.bookingStatus !== "CANCELLED" && (
        <MenuItem
          variant="destructive"
          onClick={() => setCancelBookingId(booking.id)}
        >
          <Ban /> Cancel Booking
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
            aria-label={`Actions for ${pilgrim.fullName}`}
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
            aria-label={`Actions for booking ${booking.bookingReference}`}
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

  const pilgrimColumns = buildDeparturePilgrimColumns({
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
          aria-label={`Review customisations for ${pilgrim.fullName}`}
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

  const bookingColumns = buildDepartureBookingColumns({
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
        heading={
          <SectionHeading
            title="Pilgrims"
            act={
              <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                {can.exportReports && (
                  <DropdownMenu>
                    <DropdownMenuTrigger
                      render={
                        <Button variant="outline_without_border">
                          <Download /> Export Manifest
                        </Button>
                      }
                    />
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem onClick={() => exportManifest("xlsx")}>
                        Excel (.xlsx)
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={() => exportManifest("csv")}>
                        CSV (.csv)
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                )}
              </div>
            }
          />
        }
        columns={pilgrimColumns}
        data={rows}
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search pilgrim, booking reference, family..."
        toolbar={
          <div className="grid gap-1 text-xs text-muted-foreground sm:grid-cols-3 sm:gap-4">
            <span>
              <strong className="text-foreground">{manifest.length}</strong>{" "}
              pilgrims
            </span>
            <span>
              <strong className="text-foreground">{bookings.length}</strong>{" "}
              bookings ({confirmedBookings} confirmed)
            </span>
            <span>
              <strong className="text-foreground">
                {
                  manifest.filter(
                    (pilgrim) => pilgrim.roomAssignmentStatus !== "UNASSIGNED",
                  ).length
                }
              </strong>{" "}
              rooms assigned
            </span>
          </div>
        }
        emptyMessage={
          manifest.length
            ? "No pilgrims match this search."
            : "No pilgrims yet. Bookings added to this group will appear here."
        }
        onRowClick={(pilgrim) => openBooking(pilgrim.bookingId)}
        getRowId={(pilgrim) => pilgrim.id}
        memoryKey={`${group.id}:pilgrims`}
        rowsAreButtons
        rowAriaLabel={(pilgrim) =>
          `Open booking ${pilgrim.bookingReference} for ${pilgrim.fullName}`
        }
        contextMenuContents={(pilgrim) =>
          renderPilgrimMenuItems(pilgrim, CONTEXT_MENU_SLOTS)
        }
      />

      <SeatHoldPanel bookings={bookings} sweep={seatHoldSweep} now={mountedAt} />

      {roomSaved && (
        <p
          ref={roomSavedRef}
          role="status"
          tabIndex={-1}
          className={cn("mx-4 rounded-sm px-3 py-2 text-xs", TONE_CLASS.success)}
        >
          {roomSaved.message}
        </p>
      )}
      <DataTable
        heading={
          <SectionHeading
            title="Bookings"
            act={
              <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                {can.addBookings && expiredHolds > 0 && (
                  <Button
                    variant="outline_without_border"
                    size="sm"
                    disabled={isSeatPending}
                    onClick={releaseHolds}
                  >
                    {isSeatPending ? (
                      <Loader2 className="animate-spin" />
                    ) : (
                      <TimerOff />
                    )}{" "}
                    Release {expiredHolds} expired hold
                    {expiredHolds === 1 ? "" : "s"}
                  </Button>
                )}
                {can.addBookings && waitlisted.length > 0 && (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setWaitlistOpen(true)}
                  >
                    <ArrowUpFromLine /> Promote from waitlist ({waitlisted.length})
                  </Button>
                )}
                <span className={UI_TEXT.meta}>
                  {bookings.length} booking{bookings.length === 1 ? "" : "s"}
                </span>
              </div>
            }
          />
        }
        columns={bookingColumns}
        data={bookingRows}
        search={bookingSearch}
        onSearchChange={setBookingSearch}
        searchPlaceholder="Search booking reference or primary contact..."
        emptyMessage={
          bookings.length
            ? "No bookings match this search."
            : "No bookings yet."
        }
        onRowClick={(booking) => openBooking(booking.id)}
        getRowId={(booking) => booking.id}
        memoryKey={`${group.id}:bookings`}
        rowsAreButtons
        rowAriaLabel={(booking) => `Open booking ${booking.bookingReference}`}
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
