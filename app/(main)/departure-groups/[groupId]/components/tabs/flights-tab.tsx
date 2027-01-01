"use client";

import { useLocale } from "next-intl";
import { useTranslations } from "next-intl";
import { useDataLabel } from "@/lib/i18n/use-data-label";
import SectionHeading from "@/components/shared/section-heading";
import { useDepartureCapabilities } from "@/app/(main)/departure-groups/capabilities-context";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DataTable } from "@/components/data-table/data-table";
import { type StaffRole } from "@/lib/access/departure-groups-access";
import {
  AlertTriangle,
  Download,
  MoreVertical,
  Plus,
  TicketCheck,
  Upload,
  UserMinus,
} from "lucide-react";
import React, { useMemo, useState } from "react";

import { EmptyState, ProgressBar } from "../../../components/status-badges";
import { downloadTextFile, timestampedFilename, toCsv } from "../../../csv";
import type {
  DepartureGroupFlight,
  DepartureGroupManifestRow,
  FlightDirection,
  PilgrimDeviation,
} from "../../../types";
import {
  passportText, deviationTone, formatDate } from "../../../utils";
import { TONE_CLASS, TONE_TEXT } from "@/lib/ui/tone";
import { cn } from "@/lib/utils";
import FlightBoardingPass, { hasRoute } from "./flight-boarding-pass";
import { buildFlightTicketingColumns } from "./flight-ticketing-columns";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import MountWhenOpened from "../../../components/mount-when-opened";
import { lazyDialog } from "@/lib/lazy-dialog";
import { UI_ICON, UI_ROW, UI_STACK, UI_TEXT } from "@/design-tokens";

const loadAddEditFlightDialog = () =>
  import("../add-edit-flight-dialog");
const AddEditFlightDialog = lazyDialog(loadAddEditFlightDialog);
const loadBulkUploadTicketsDialog = () =>
  import("../bulk-upload-tickets-dialog");
const BulkUploadTicketsDialog = lazyDialog(loadBulkUploadTicketsDialog);
const loadFlightItineraryDialog = () =>
  import("../flight-itinerary-dialog");
const FlightItineraryDialog = lazyDialog(loadFlightItineraryDialog);
const loadFlightTicketingDialog = () =>
  import("../flight-ticketing-dialog");
const FlightTicketingDialog = lazyDialog(loadFlightTicketingDialog);
const loadMarkTicketsIssuedDialog = () =>
  import("../mark-tickets-issued-dialog");
const MarkTicketsIssuedDialog = lazyDialog(loadMarkTicketsIssuedDialog);

interface FlightsTabProps {
  recordIds?: string[];
  ticketingPilgrimIds?: string[];
  groupId: string;
  /** ISO date (YYYY-MM-DD) — the trip's start day. */
  groupDepartureDate: string;
  /** ISO date (YYYY-MM-DD) — the trip's end day. */
  groupReturnDate: string;
  flights: DepartureGroupFlight[];
  manifest: DepartureGroupManifestRow[];
  role: StaffRole;
}

function SummaryStat({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:gap-1.5">
      <dt className={UI_TEXT.meta}>{label}</dt>
      <dd className={`${UI_TEXT.bodyStrong} tabular-nums`}>
        {children}
      </dd>
    </div>
  );
}

/** Client-side CSV export of the flight summary and per-pilgrim ticketing. */
function exportFlightManifest(
  flights: DepartureGroupFlight[],
  manifest: DepartureGroupManifestRow[],
  canViewPassports: boolean,
): void {
  const rows: string[][] = [
    [
      "Direction",
      "Airline",
      "Flight Number",
      "Route",
      "Status",
      "PNR",
      "Seats Held",
      "Seats Ticketed",
    ],
    ...flights.map((f) => [
      f.direction === "OUTBOUND" ? "Outbound" : "Return",
      f.airline,
      f.flightNumber ?? "—",
      `${f.originAirportCode} -> ${f.destinationAirportCode}`,
      f.status,
      f.pnr ?? "—",
      String(f.seatsHeld),
      String(f.seatsTicketed),
    ]),
    [],
    [
      "Pilgrim",
      "Passport",
      "Booking Reference",
      "Seat Status",
      "Flight Status",
    ],
    ...manifest.map((row) => [
      row.fullName,
      passportText(row.passportNumber, canViewPassports),
      row.bookingReference,
      row.seatStatus,
      row.flightStatus,
    ]),
  ];

  downloadTextFile(timestampedFilename("flight-manifest"), toCsv(rows));
}

const FlightsTab = ({
  recordIds,
  ticketingPilgrimIds,
  groupId,
  groupDepartureDate,
  groupReturnDate,
  flights,
  manifest,
  role,
}: FlightsTabProps) => {
  const locale = useLocale();
  const td = useTranslations("detail");
  const say = useDataLabel();
  const can = useDepartureCapabilities(role);
  const visibleFlights = recordIds
    ? flights.filter((flight) => recordIds.includes(flight.id))
    : flights;
  const activeFlights = visibleFlights.filter(
    (flight) => flight.status !== "CANCELLED",
  );
  // ISO dates, so they sort as text.
  const earliestDeadline =
    activeFlights
      .flatMap((flight) => flight.ticketingDeadline ?? [])
      .sort()[0] ?? null;
  // Memoised so the search below only recomputes when the manifest or the search changes.
  const ticketed = useMemo(
    () => manifest.filter((row) => row.flightStatus === "TICKETED"),
    [manifest],
  );
  const withDocument = manifest.filter((row) => !!row.ticketFilePath);
  const exceptions = useMemo(
    () =>
      manifest.filter(
        (row) =>
          row.flightStatus !== "TICKETED" && row.flightStatus !== "CANCELLED",
      ),
    [manifest],
  );
  const ticketedPercent =
    manifest.length === 0
      ? 0
      : Math.round((ticketed.length / manifest.length) * 100);

  const existingDirections = flights.map(
    (f) => f.direction,
  ) as FlightDirection[];
  const availableDirections = (
    ["OUTBOUND", "RETURN"] as FlightDirection[]
  ).filter((d) => !existingDirections.includes(d));

  const [flightDialog, setFlightDialog] = useState<
    { mode: "add" } | { mode: "edit"; flight: DepartureGroupFlight } | null
  >(null);
  const [itineraryFlight, setItineraryFlight] =
    useState<DepartureGroupFlight | null>(null);
  const [ticketingOpen, setTicketingOpen] = useState(false);
  const [markIssuedOpen, setMarkIssuedOpen] = useState(false);
  const [bulkUploadOpen, setBulkUploadOpen] = useState(false);
  const [ticketSearch, setTicketSearch] = useState("");
  const ticketingRows = useMemo(() => {
    const affected = ticketingPilgrimIds ? new Set(ticketingPilgrimIds) : null;
    const ordered = [...exceptions, ...ticketed].filter(
      (row) => !affected || affected.has(row.id),
    );
    const needle = ticketSearch.trim().toLowerCase();
    if (!needle) return ordered;
    return ordered.filter((pilgrim) =>
      [
        pilgrim.fullName,
        pilgrim.passportNumber ?? "",
        pilgrim.bookingReference,
        pilgrim.seatStatus,
        pilgrim.flightStatus,
      ]
        .join(" ")
        .toLowerCase()
        .includes(needle),
    );
  }, [exceptions, ticketSearch, ticketed, ticketingPilgrimIds]);
  const ticketingColumns = buildFlightTicketingColumns({ say,
    departureGroupId: groupId,
    canManage: can.manageFlights,
    canViewPassports: can.viewSensitiveTravellerData,
  });

  return (
    <div className={UI_STACK.page}>
      <MountWhenOpened open={flightDialog !== null}>
        <AddEditFlightDialog
          flight={flightDialog?.mode === "edit" ? flightDialog.flight : null}
          departureGroupId={groupId}
          existingDirections={existingDirections}
          groupDepartureDate={groupDepartureDate}
          groupReturnDate={groupReturnDate}
          otherDirectionFlight={
            flightDialog?.mode === "edit"
              ? (flights.find(
                  (f) =>
                    f.direction !== flightDialog.flight.direction &&
                    f.status !== "CANCELLED",
                ) ?? null)
              : (flights.find((f) => f.status !== "CANCELLED") ?? null)
          }
          open={flightDialog !== null}
          onClose={() => setFlightDialog(null)}
        />
      </MountWhenOpened>
      <MountWhenOpened open={itineraryFlight !== null}>
        <FlightItineraryDialog
          flight={itineraryFlight}
          open={itineraryFlight !== null}
          onClose={() => setItineraryFlight(null)}
        />
      </MountWhenOpened>
      <MountWhenOpened open={ticketingOpen}>
        <FlightTicketingDialog
          flights={visibleFlights}
          departureGroupId={groupId}
          open={ticketingOpen}
          onClose={() => setTicketingOpen(false)}
        />
      </MountWhenOpened>
      <MountWhenOpened open={markIssuedOpen}>
        <MarkTicketsIssuedDialog
          flights={visibleFlights}
          manifest={manifest}
          departureGroupId={groupId}
          open={markIssuedOpen}
          onClose={() => setMarkIssuedOpen(false)}
        />
      </MountWhenOpened>
      <MountWhenOpened open={bulkUploadOpen}>
        <BulkUploadTicketsDialog
          departureGroupId={groupId}
          open={bulkUploadOpen}
          onClose={() => setBulkUploadOpen(false)}
        />
      </MountWhenOpened>

      {/* Totals across the flights; each flight's own detail is on its pass. */}
      <Card className="relative gap-x-4 gap-y-4 py-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-y-3 sm:py-3">
        <h2 className="sr-only">{say("Flight summary")}</h2>
        {visibleFlights.length > 0 ? (
          <dl className="grid grid-cols-2 gap-x-4 gap-y-4 max-sm:pr-10 sm:flex sm:flex-wrap sm:items-center sm:gap-x-5 sm:gap-y-2">
            <SummaryStat label={say("Flights")}>
              {recordIds
                ? activeFlights.filter(hasRoute).length
                : td("ofTwo", { count: activeFlights.filter(hasRoute).length })}
            </SummaryStat>
            <SummaryStat label={say("Travellers ticketed")}>
              <span className="inline-flex items-center gap-2">
                {ticketed.length} / {manifest.length}
                <ProgressBar percent={ticketedPercent} className="w-16" />
              </span>
            </SummaryStat>
            <SummaryStat label={say("Documents")}>
              {withDocument.length} / {manifest.length}
            </SummaryStat>
            <SummaryStat label={say("Deadline")}>
              {formatDate(earliestDeadline, locale)}
            </SummaryStat>
          </dl>
        ) : (
          <EmptyState
            title={say("No flights recorded")}
            description={say("Add the outbound and return sectors to start tracking seats and ticketing.")}
          />
        )}

        <div className="flex flex-wrap items-center gap-2 empty:hidden sm:ml-auto">
          {!recordIds &&
            can.manageFlights &&
            availableDirections.length > 0 && (
              <Button
                variant="secondary"
                onClick={() => setFlightDialog({ mode: "add" })}
              >
                <Plus />{" "}{say("Add Flight")}
              </Button>
            )}

          {can.manageFlights && can.exportReports && (
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button
                    variant={"outline_without_border"}
                    aria-label={say("Flight actions")}
                    className="max-sm:absolute max-sm:top-3 max-sm:right-3"
                  >
                    <MoreVertical />
                  </Button>
                }
              />
              <DropdownMenuContent>
                {can.manageFlights && (
                  <DropdownMenuItem
                    disabled={flights.length === 0}
                    onClick={() => setTicketingOpen(true)}
                  >
                    <Upload />{" "}{say("Upload Ticket / PNR")}
                  </DropdownMenuItem>
                )}
                {can.manageFlights && (
                  <DropdownMenuItem
                    disabled={flights.length === 0}
                    onClick={() => setMarkIssuedOpen(true)}
                  >
                    <TicketCheck />{" "}{say("Mark Tickets Issued")}
                  </DropdownMenuItem>
                )}
                {can.exportReports && (
                  <DropdownMenuItem
                    onClick={() =>
                      exportFlightManifest(
                        visibleFlights,
                        manifest,
                        can.viewSensitiveTravellerData,
                      )
                    }
                  >
                    <Download />{" "}{say("Export Flight Manifest")}
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      </Card>

      {visibleFlights.map((flight) => (
        <FlightBoardingPass
          key={flight.id}
          flight={flight}
          canManage={can.manageFlights}
          onEdit={(f) => setFlightDialog({ mode: "edit", flight: f })}
          onViewItinerary={setItineraryFlight}
        />
      ))}

      {/* Flight deviations — travellers with non-standard flight arrangements */}
      {(() => {
        const FLIGHT_DEV_TYPES = new Set([
          "OWN_FLIGHT",
          "LAND_ONLY",
          "CABIN_UPGRADE",
          "SEAT_PREFERENCE",
          "EXTENDED_STAY",
        ]);
        const flightDevs: {
          pilgrimName: string;
          deviation: PilgrimDeviation;
        }[] = [];
        for (const row of manifest) {
          for (const d of row.deviations) {
            if (
              FLIGHT_DEV_TYPES.has(d.deviationType) &&
              d.status !== "DECLINED" &&
              d.status !== "CANCELLED"
            ) {
              flightDevs.push({ pilgrimName: row.fullName, deviation: d });
            }
          }
        }

        if (flightDevs.length === 0) return null;

        const excludedCount = manifest.filter((r) =>
          r.deviations.some(
            (d) =>
              (d.deviationType === "OWN_FLIGHT" ||
                d.deviationType === "LAND_ONLY") &&
              (d.status === "APPROVED" || d.status === "ARRANGED"),
          ),
        ).length;

        return (
          <Card className="gap-4">
            <SectionHeading
              title={say("Flight deviations")}
              act={
                <div className="flex w-full flex-wrap items-center gap-3 text-xs text-muted-foreground sm:w-auto sm:justify-end">
                  {excludedCount > 0 && (
                    <span className={UI_ROW.tight}>
                      <UserMinus className={UI_ICON.sm} />
                      {excludedCount}{" "}{say("traveller")}
                      {excludedCount === 1 ? "" : "s"}{" "}{say("off group flight")}
                    </span>
                  )}
                  <span>
                    {flightDevs.length}{" "}{say("deviation")}
                    {flightDevs.length === 1 ? "" : "s"}
                  </span>
                </div>
              }
            />
            <div className="flex flex-col divide-y divide-border/20">
              {flightDevs.map(({ pilgrimName, deviation }) => (
                <div
                  key={deviation.id}
                  className={`${UI_STACK.sm} items-start justify-between py-2.5 sm:flex-row sm:gap-3`}
                >
                  <div className="min-w-0">
                    <p className={UI_TEXT.body}>{pilgrimName}</p>
                    <p className={UI_TEXT.caption}>
                      {deviation.deviationType.replace(/_/g, " ")} —{" "}
                      {deviation.summary}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5 sm:justify-end">
                    {deviation.blocksDeparture && (
                      <AlertTriangle
                        className={cn("size-3.5", TONE_TEXT.warning)}
                      />
                    )}
                    <Badge
                      className={cn(
                        "text-xs",
                        TONE_CLASS[deviationTone(deviation.status)],
                      )}
                    >
                      {deviation.status}
                    </Badge>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        );
      })()}

      {/* Per-pilgrim flight state */}
      <DataTable
        header={{
          title: say("Per-pilgrim ticketing"),
          meta:
            exceptions.length === 0
              ? say("No exceptions")
              : td("needingAttention", { count: exceptions.length }),
          actions: [
            can.manageFlights && {
              label: say("Upload Tickets"),
              icon: <Upload />,
              variant: "outline_without_border",
              size: "sm",
              onSelect: () => setBulkUploadOpen(true),
            },
          ],
        }}
        columns={ticketingColumns}
        data={ticketingRows}
        search={ticketSearch}
        onSearchChange={setTicketSearch}
        searchPlaceholder={say("Search pilgrim, passport, booking, or ticket status...")}
        emptyMessage={
          manifest.length === 0
            ? say("No pilgrims to ticket yet.")
            : say("No pilgrims match this search.")
        }
        getRowId={(pilgrim) => pilgrim.id}
      />
    </div>
  );
};

export default FlightsTab;
