"use client";

import { useLocale } from "next-intl";
import { useTranslations } from "next-intl";
import { useDataLabel } from "@/lib/i18n/use-data-label";
import { useDepartureCapabilities } from "@/app/(main)/departure-groups/capabilities-context";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { toast } from "@/components/ui/toast";
import { type StaffRole } from "@/lib/access/departure-groups-access";
import { cn } from "@/lib/utils";
import {
  ChevronRight,
  Download,
  Eye,
  Hourglass,
  Loader2,
  MegaphoneIcon,
  Send,
  Upload,
  XCircle,
} from "lucide-react";
import type { ColumnDef } from "@tanstack/react-table";
import { DataTable } from "@/components/data-table/data-table";
import { FilterMenu } from "@/components/data-table/filter-menu";
import { ALL_FILTER_VALUE } from "@/components/data-table/filter-select";
import { header } from "@/components/data-table/sortable-header";
import React, { useMemo, useState, useTransition } from "react";

import AiIssuesPopover from "../ai-issues-popover";
import {
  PermissionDenied,
  ProgressBar,
  VisaStatusBadge,
} from "../../../components/status-badges";
import { markVisasUnderReviewAction } from "../../../actions";
import { downloadTextFile, timestampedFilename, toCsv } from "../../../csv";
import { createDocumentDownloadUrl } from "../../../document-storage";
import type {
  DepartureGroupBooking,
  DepartureGroupListItem,
  DepartureGroupManifestRow,
  DepartureGroupPackageSnapshot,
  GroupActivityLog,
  PilgrimVisaStatus,
} from "../../../types";
import {
  passportText, formatDate } from "../../../utils";
import { TONE_TEXT } from "@/lib/ui/tone";
import MountWhenOpened from "../../../components/mount-when-opened";
import { lazyDialog } from "@/lib/lazy-dialog";
import { UI_DIALOG, UI_STACK, UI_TEXT } from "@/design-tokens";

const loadMarkApplicationsSubmittedDialog = () =>
  import("../mark-applications-submitted-dialog");
const MarkApplicationsSubmittedDialog = lazyDialog(loadMarkApplicationsSubmittedDialog);
const loadPilgrimDocumentsDrawer = () =>
  import("../pilgrim-documents-drawer");
const PilgrimDocumentsDrawer = lazyDialog(loadPilgrimDocumentsDrawer);
const loadRejectVisaDialog = () =>
  import("../reject-visa-dialog");
const RejectVisaDialog = lazyDialog(loadRejectVisaDialog);
const loadSendReminderDialog = () =>
  import("../send-reminder-dialog");
const SendReminderDialog = lazyDialog(loadSendReminderDialog);
const loadUploadVisaDialog = () =>
  import("../upload-visa-dialog");
const UploadVisaDialog = lazyDialog(loadUploadVisaDialog);
const ReviewVisaDialog = lazyDialog(() => import("../review-visa-dialog"));

interface DocumentsVisaTabProps {
  manifest: DepartureGroupManifestRow[];
  bookings: DepartureGroupBooking[];
  group: DepartureGroupListItem;
  activity: GroupActivityLog[];
  snapshot: DepartureGroupPackageSnapshot;
  role: StaffRole;
  /** Slice to open on, when arrived at from an Overview blocker. */
  recordIds?: string[];
}

const SUBTABS = [
  "All Requirements",
  "Missing Documents",
  "Under Review",
  "Visa Queue",
  "Rejected / Issues",
] as const;

type Subtab = (typeof SUBTABS)[number];

const UNRESOLVED_VISA: PilgrimVisaStatus[] = [
  "NOT_STARTED",
  "DOCUMENTS_PENDING",
  "READY_TO_SUBMIT",
  "SUBMITTED",
  "UNDER_REVIEW",
];

const progressTone = (percent: number) =>
  percent >= 100 ? "success" : "warning";

/**
 * Document and visa completion is not a separate ledger — it is the same
 * manifest, sliced. Every change here feeds the pilgrim's status, the group
 * readiness score and the Overview blockers.
 */
const DocumentsVisaTab = ({
  manifest,
  bookings,
  group,
  activity,
  snapshot,
  role,
  recordIds,
}: DocumentsVisaTabProps) => {
  const locale = useLocale();
  const td = useTranslations("detail");
  const say = useDataLabel();
  const can = useDepartureCapabilities(role);
  const [isPending, startTransition] = useTransition();
  const [reviewingId, setReviewingId] = useState<string | null>(null);
  const [subtab, setSubtab] = useState<Subtab>("All Requirements");
  // The per-document work happens in the drawer now: a traveller's checklist
  // is eight distinct decisions with eight distinct owners, not one button.
  const [openPilgrimId, setOpenPilgrimId] = useState<string | null>(null);
  const [reviewingVisaId, setReviewingVisaId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [rejectingVisaFor, setRejectingVisaFor] =
    useState<DepartureGroupManifestRow | null>(null);

  const [submittedDialogOpen, setSubmittedDialogOpen] = useState(false);
  const [uploadVisaOpen, setUploadVisaOpen] = useState(false);
  const [reminderPickerOpen, setReminderPickerOpen] = useState(false);
  const [reminderBookingId, setReminderBookingId] = useState<string | null>(
    null,
  );

  const rows = useMemo(() => {
    if (recordIds) {
      const affected = new Set(recordIds);
      return manifest.filter((row) => affected.has(row.id));
    }
    switch (subtab) {
      case "Missing Documents":
        return manifest.filter(
          (row) => row.documentsCompleted < row.documentsRequired,
        );
      case "Under Review":
        return manifest.filter(
          (row) =>
            row.visaStatus === "UNDER_REVIEW" || row.visaStatus === "SUBMITTED",
        );
      case "Visa Queue":
        return manifest.filter((row) =>
          UNRESOLVED_VISA.includes(row.visaStatus),
        );
      case "Rejected / Issues":
        return manifest.filter(
          (row) =>
            row.visaStatus === "REJECTED" ||
            row.visaStatus === "REWORK_REQUIRED",
        );
      default:
        return manifest;
    }
  }, [manifest, subtab, recordIds]);

  const bookingsById = useMemo(
    () => new Map(bookings.map((booking) => [booking.id, booking])),
    [bookings],
  );
  const travellersByBooking = useMemo(() => {
    const map = new Map<string, DepartureGroupManifestRow[]>();
    for (const row of manifest) {
      const list = map.get(row.bookingId);
      if (list) list.push(row);
      else map.set(row.bookingId, [row]);
    }
    return map;
  }, [manifest]);

  const bookingsNeedingReminder = useMemo(() => {
    const seen = new Set<string>();
    const list: { booking: DepartureGroupBooking; outstanding: number }[] = [];
    for (const row of recordIds ? rows : manifest) {
      if (row.documentsCompleted >= row.documentsRequired) continue;
      if (seen.has(row.bookingId)) continue;
      seen.add(row.bookingId);
      const booking = bookingsById.get(row.bookingId);
      if (!booking || booking.bookingStatus === "CANCELLED") continue;
      list.push({
        booking,
        outstanding: (travellersByBooking.get(row.bookingId) ?? []).filter(
          (t) => t.documentsCompleted < t.documentsRequired,
        ).length,
      });
    }
    return list;
  }, [recordIds, rows, manifest, bookingsById, travellersByBooking]);

  const reminderBooking = reminderBookingId
    ? (bookingsById.get(reminderBookingId) ?? null)
    : null;

  const openReminder = () => {
    if (bookingsNeedingReminder.length === 0) {
      toast.add({
        title: say("Nothing to remind"),
        description: recordIds
          ? say("The affected bookings have no outstanding documents.")
          : say("Every booking on this group has complete documents."),
      });
      return;
    }
    if (bookingsNeedingReminder.length === 1) {
      setReminderBookingId(bookingsNeedingReminder[0].booking.id);
      return;
    }
    setReminderPickerOpen(true);
  };

  /**
   * Acknowledges that the consulate has picked a lodged application up.
   *
   * `UNDER_REVIEW` had a badge, a filter and a subtab of its own but nothing
   * that could produce it, so "Under Review" could only ever mean "posted and
   * not yet heard back". Done per row rather than in bulk: the consulate
   * acknowledges files as it reaches them, not all at once.
   */
  const moveToReview = (row: DepartureGroupManifestRow) => {
    setReviewingId(row.id);
    startTransition(async () => {
      try {
        const result = await markVisasUnderReviewAction({
          departureGroupId: group.id,
          pilgrimIds: [row.id],
        });
        if (!result.ok) {
          toast.add({
            title: say("Could not move to review"),
            description: result.error,
          });
          return;
        }
        toast.add({
          title: say("Application under review"),
          description: td("withConsulate", { name: row.fullName }),
        });
      } catch {
        toast.add({
          title: say("Could not move to review"),
          description: say("The change did not reach the server. Try again."),
        });
      } finally {
        setReviewingId(null);
      }
    });
  };

  const viewVisaFile = (path: string) => {
    const tab = window.open("", "_blank");
    if (tab) tab.opener = null;
    startTransition(async () => {
      const link = await createDocumentDownloadUrl(path);
      if (!link.ok) {
        tab?.close();
        toast.add({ title: say("Could not open"), description: link.error });
        return;
      }
      if (tab) tab.location.replace(link.url);
      else window.open(link.url, "_blank", "noopener,noreferrer");
    });
  };

  /** Client-side export of the current slice — respects the active subtab. */
  const exportVisaBatch = () => {
    if (rows.length === 0) {
      toast.add({
        title: say("Nothing to export"),
        description: td("subtabEmpty", { subtab: say(subtab) }),
      });
      return;
    }

    const matrix: string[][] = [
      [
        "Pilgrim",
        "Passport",
        "Booking Reference",
        "Documents Completed",
        "Documents Required",
        "Documents %",
        "Visa Status",
        "Visa Submitted",
        "Visa ID",
        "Visa Issue Note",
      ],
      ...rows.map((row) => [
        row.fullName,
        passportText(row.passportNumber, can.viewSensitiveTravellerData),
        row.bookingReference,
        String(row.documentsCompleted),
        String(row.documentsRequired),
        String(row.documentCompletionPercent),
        row.visaStatus,
        row.visaSubmittedAt ? row.visaSubmittedAt.slice(0, 10) : "",
        row.visaId ?? "",
        row.visaIssueNote ?? "",
      ]),
    ];

    downloadTextFile(
      timestampedFilename(`${group.groupCode}-visa-batch`),
      toCsv(matrix),
    );
    toast.add({
      title: say("Export ready"),
      description: td("exportedFrom", { count: rows.length, subtab: say(subtab) }),
    });
  };

  if (!can.manageDocumentsAndVisa && !can.viewSensitiveTravellerData) {
    return (
      <Card>
        <PermissionDenied what={say("Traveller documents and visa data")} />
      </Card>
    );
  }

  const documentsComplete = manifest.filter(
    (row) => row.documentsCompleted === row.documentsRequired,
  ).length;
  const visasApproved = manifest.filter(
    (row) => row.visaStatus === "APPROVED",
  ).length;

  // The per-pilgrim checklist length was frozen from the snapshot's traveller
  // requirements when each booking was created, so it is read back off the
  // manifest rather than guessed — a group copied without the traveller
  // requirements has a different count, and hardcoding one would lie about it.
  const documentsPerPilgrim =
    manifest.length > 0 ? manifest[0].documentsRequired : 0;
  const mixedRequirements = manifest.some(
    (row) => row.documentsRequired !== documentsPerPilgrim,
  );

  const searchTerm = search.trim().toLowerCase();
  const searchedRows = searchTerm
    ? rows.filter((row) =>
        [
          row.fullName,
          passportText(row.passportNumber, can.viewSensitiveTravellerData),
          row.bookingReference,
          row.visaId ?? "",
        ].some((value) => value.toLowerCase().includes(searchTerm)),
      )
    : rows;

  const columns: ColumnDef<DepartureGroupManifestRow>[] = [
    {
      id: "pilgrim",
      header: header(say("Pilgrim")),
      cell: ({ row: { original: row } }) => <span className={UI_TEXT.body}>{row.fullName}</span>,
    },
    {
      id: "passport",
      header: header(say("Passport")),
      cell: ({ row: { original: row } }) => (
        <span className={UI_TEXT.numberMuted}>
          {passportText(row.passportNumber, can.viewSensitiveTravellerData)}
        </span>
      ),
    },
    {
      id: "documents",
      header: header(say("Documents")),
      cell: ({ row: { original: row } }) => (
        <div className={`${UI_STACK.xs} min-w-24`}>
          <span className={UI_TEXT.number}>
            {row.documentsCompleted} / {row.documentsRequired}
          </span>
          <ProgressBar
            percent={row.documentCompletionPercent}
            tone={
              row.visaStatus === "REJECTED" || row.visaStatus === "REWORK_REQUIRED"
                ? "danger"
                : progressTone(row.documentCompletionPercent)
            }
          />
        </div>
      ),
    },
    {
      id: "visaStatus",
      header: header(say("Visa status")),
      cell: ({ row: { original: row } }) => <VisaStatusBadge value={row.visaStatus} />,
    },
    {
      id: "submitted",
      header: header(say("Submitted")),
      cell: ({ row: { original: row } }) => (
        <span className={UI_TEXT.meta}>{formatDate(row.visaSubmittedAt, locale)}</span>
      ),
    },
    {
      id: "visaId",
      header: header(say("Visa ID")),
      cell: ({ row: { original: row } }) => (
        <span className={UI_TEXT.numberMuted}>{row.visaId ?? "—"}</span>
      ),
    },
    {
      id: "issue",
      header: header(say("Issue")),
      cell: ({ row: { original: row } }) => (
        <span className={cn("block max-w-55 truncate text-xs", TONE_TEXT.warning)}>
          {row.visaIssueNote ?? "—"}
        </span>
      ),
    },
    {
      // Not "actions": the mobile card puts that id in its corner, which only fits one button.
      id: "rowActions",
      header: header(say("Actions")),
      meta: { align: "right" },
      cell: ({ row: { original: row } }) => (
        <div onClick={(event) => event.stopPropagation()}>
          <div className="flex items-center justify-end gap-1">
                        {row.visaFilePath && (
                          <Button
                            variant="ghost"
                            size="xs"
                            title={say("View the uploaded visa file")}
                            onClick={() => viewVisaFile(row.visaFilePath!)}
                          >
                            <Eye />
                          </Button>
                        )}
                        {row.visaAiStatus === "COMPLETE" &&
                          (row.visaAiIssues?.length ?? 0) > 0 && (
                            <AiIssuesPopover
                              title={td("visaCheck", { name: row.fullName })}
                              issues={row.visaAiIssues!}
                            />
                          )}
                        {can.manageDocumentsAndVisa &&
                          can.viewSensitiveTravellerData &&
                          row.visaStatus === "UNDER_REVIEW" &&
                          row.visaId &&
                          row.visaFilePath && (
                            <Button size="xs" onClick={() => setReviewingVisaId(row.id)}>
                              {say("Review")}
                            </Button>
                          )}
                        {can.manageDocumentsAndVisa &&
                          row.visaStatus === "SUBMITTED" && (
                            <Button
                              variant="ghost"
                              size="xs"
                              title={say("Consulate has picked this up — move to under review")}
                              disabled={isPending && reviewingId === row.id}
                              onClick={() => moveToReview(row)}
                            >
                              {isPending && reviewingId === row.id ? (
                                <Loader2 className="animate-spin" />
                              ) : (
                                <Hourglass />
                              )}
                            </Button>
                          )}
                        {can.manageDocumentsAndVisa &&
                          (row.visaStatus === "SUBMITTED" ||
                            row.visaStatus === "UNDER_REVIEW") && (
                            <Button
                              variant="ghost"
                              size="xs"
                              title={say("Record a refusal")}
                              onClick={() => setRejectingVisaFor(row)}
                            >
                              <XCircle />
                            </Button>
                          )}
                        <Button
                          variant="ghost"
                          size="xs"
                          title={say("Open document checklist")}
                          aria-label={td("openChecklistFor", { name: row.fullName })}
                          onClick={() => setOpenPilgrimId(row.id)}
                        >
                          <ChevronRight />
                        </Button>
                      </div>
        </div>
      ),
    },
  ];

  return (
    <div className={UI_STACK.page}>
      <MountWhenOpened open={submittedDialogOpen}>
        <MarkApplicationsSubmittedDialog
          manifest={recordIds ? rows : manifest}
          departureGroupId={group.id}
          open={submittedDialogOpen}
          onClose={() => setSubmittedDialogOpen(false)}
        />
      </MountWhenOpened>
      <MountWhenOpened open={uploadVisaOpen}>
        <UploadVisaDialog
          manifest={recordIds ? rows : manifest}
          departureGroupId={group.id}
          open={uploadVisaOpen}
          onClose={() => setUploadVisaOpen(false)}
        />
      </MountWhenOpened>
      <MountWhenOpened open={openPilgrimId !== null}>
        <PilgrimDocumentsDrawer
          row={manifest.find((r) => r.id === openPilgrimId) ?? null}
          departureGroupId={group.id}
          role={role}
          open={openPilgrimId !== null}
          onClose={() => setOpenPilgrimId(null)}
        />
      </MountWhenOpened>
      <MountWhenOpened open={reviewingVisaId !== null}>
        <ReviewVisaDialog
          row={manifest.find((r) => r.id === reviewingVisaId) ?? null}
          departureGroupId={group.id}
          open={reviewingVisaId !== null}
          onViewFile={viewVisaFile}
          onClose={() => setReviewingVisaId(null)}
        />
      </MountWhenOpened>
      <MountWhenOpened open={rejectingVisaFor !== null}>
        <RejectVisaDialog
          row={rejectingVisaFor}
          departureGroupId={group.id}
          open={rejectingVisaFor !== null}
          onClose={() => setRejectingVisaFor(null)}
        />
      </MountWhenOpened>
      {can.sendGroupCommunications && (
        <MountWhenOpened open={reminderBookingId !== null}>
          <SendReminderDialog
            kind={reminderBookingId ? "DOCUMENT" : null}
            booking={reminderBooking}
            travellers={travellersByBooking.get(reminderBookingId ?? "") ?? []}
            group={group}
            activity={activity}
            role={role}
            currency={snapshot.currency || "LKR"}
            open={reminderBookingId !== null}
            onClose={() => setReminderBookingId(null)}
          />
        </MountWhenOpened>
      )}
      <Dialog
        open={reminderPickerOpen}
        onOpenChange={(open) => setReminderPickerOpen(open)}
      >
        <DialogContent className={UI_DIALOG.md}>
          <DialogHeader>
            <DialogTitle>{say("Select a booking to remind")}</DialogTitle>
            <DialogDescription>
              {bookingsNeedingReminder.length}{" "}{say("booking")}
              {bookingsNeedingReminder.length === 1 ? "" : "s"}{" "}{say("still have outstanding documents.")}
            </DialogDescription>
          </DialogHeader>
          <div className={`${UI_STACK.xs} max-h-80 overflow-y-auto custom-scroll`}>
            {bookingsNeedingReminder.map(({ booking, outstanding }) => (
              <button
                key={booking.id}
                type="button"
                className="flex items-center justify-between gap-3 rounded-sm px-2.5 py-2 text-left hover:bg-muted/50"
                onClick={() => {
                  setReminderPickerOpen(false);
                  setReminderBookingId(booking.id);
                }}
              >
                <div className="min-w-0">
                  <p className={`${UI_TEXT.body} truncate`}>
                    {booking.bookingReference} · {booking.primaryContactName}
                  </p>
                  <p className={`${UI_TEXT.caption} truncate`}>
                    {booking.primaryContactPhone}
                  </p>
                </div>
                <span className={`${UI_TEXT.numberMuted} shrink-0`}>
                  {outstanding}{" "}{say("outstanding")}
                </span>
              </button>
            ))}
          </div>
        </DialogContent>
      </Dialog>

      <DataTable
        header={{
          title: say("Documents & Visa"),
          actions: [
            can.sendGroupCommunications && {
              label: say("Draft document reminder"),
              icon: <MegaphoneIcon />,
              variant: bookingsNeedingReminder.length > 0 ? "secondary" : "outline_without_border",
              onSelect: openReminder,
            },
            (can.manageDocumentsAndVisa || can.exportReports) && {
              label: say("Visa actions"),
              variant: "outline_without_border",
              items: [
                ...(can.manageDocumentsAndVisa
                  ? [
                      {
                        label: say("Mark Application Submitted"),
                        icon: <Send />,
                        onSelect: () => setSubmittedDialogOpen(true),
                      },
                      { label: say("Upload Visa"), icon: <Upload />, onSelect: () => setUploadVisaOpen(true) },
                    ]
                  : []),
                ...(can.exportReports
                  ? [{ label: say("Export Visa Batch"), icon: <Download />, onSelect: exportVisaBatch }]
                  : []),
              ],
            },
          ],
        }}
        heading={
          <div className="flex flex-col gap-4">
              <div className="grid gap-4 sm:grid-cols-3 mt-2">
                <div className={UI_STACK.field}>
                  <span className={UI_TEXT.meta}>
                    {say("Documents complete")}
                  </span>
                  <span className={UI_TEXT.figure}>
                    {documentsComplete} / {manifest.length}{" "}{say("pilgrims")}
                  </span>
                  <ProgressBar
                    percent={
                      manifest.length === 0
                        ? 0
                        : Math.round((documentsComplete / manifest.length) * 100)
                    }
                    tone={progressTone(
                      manifest.length === 0 ? 0 : (documentsComplete / manifest.length) * 100,
                    )}
                  />
                </div>
                <div className={UI_STACK.field}>
                  <span className={UI_TEXT.meta}>{say("Visas issued")}</span>
                  <span className={UI_TEXT.figure}>
                    {visasApproved} / {manifest.length}
                  </span>
                  <ProgressBar
                    percent={
                      manifest.length === 0
                        ? 0
                        : Math.round((visasApproved / manifest.length) * 100)
                    }
                    tone={progressTone(
                      manifest.length === 0 ? 0 : (visasApproved / manifest.length) * 100,
                    )}
                  />
                </div>
                <div className={UI_STACK.field}>
                  <span className={UI_TEXT.meta}>
                    {say("Documents required")}
                  </span>
                  <span className={UI_TEXT.figure}>
                    {manifest.length === 0
                      ? say("No pilgrims yet")
                      : mixedRequirements
                        ? say("Varies by booking")
                        : td("documentsPerPilgrim", { count: documentsPerPilgrim })}
                  </span>
                  <span className={UI_TEXT.caption}>
                    {say("Copied from")}{" "}{snapshot.packageName || say("the package template")}
                  </span>
                </div>
              </div>
          </div>
        }
        toolbar={
          !recordIds && (
            <FilterMenu
              groups={[
                {
                  key: "subtab",
                  label: say("Show"),
                  value: subtab === "All Requirements" ? ALL_FILTER_VALUE : subtab,
                  options: SUBTABS.slice(1).map((entry) => ({ value: entry, label: entry })),
                },
              ]}
              allLabel={say("All Requirements")}
              onChange={(_, value) =>
                setSubtab(value === ALL_FILTER_VALUE ? "All Requirements" : (value as Subtab))
              }
              onClear={() => setSubtab("All Requirements")}
            />
          )
        }
        columns={columns}
        data={searchedRows}
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder={say("Search pilgrim, passport, booking, or visa ID...")}
        emptyMessage={search ? undefined : td("subtabClear", { subtab: say(subtab) })}
        onRowClick={(row) => setOpenPilgrimId(row.id)}
        getRowId={(row) => row.id}
        resetPageToken={subtab}
      />
    </div>
  );
};

export default DocumentsVisaTab;
