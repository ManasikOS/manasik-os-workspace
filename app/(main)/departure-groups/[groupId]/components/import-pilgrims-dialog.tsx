"use client";

import { useTranslations } from "next-intl";
import { useDataLabel } from "@/lib/i18n/use-data-label";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";
import { groupBookingSchema } from "@/lib/validations/departure-groups";
import {
  CheckCircle2,
  CircleAlert,
  Download,
  FileUp,
  Loader2,
  RotateCcw,
  TriangleAlert,
  Upload,
} from "lucide-react";
import React, { useMemo, useRef, useState, useTransition } from "react";

import {
  importGroupPilgrimsAction,
  type ImportBookingRowResult,
} from "../../actions";
import { downloadBinaryFile, downloadTextFile } from "../../csv";
import {
  buildPilgrimImportCandidates,
  pilgrimImportTemplateCsv,
  pilgrimImportTemplateMatrix,
  type PilgrimImportCandidate,
} from "../../manifest";
import type {
  DepartureGroupListItem,
  DepartureGroupPricing,
} from "../../types";
import { ROOM_TYPE_LABELS } from "../../utils";
import { matrixToXlsx, readSpreadsheetFile, XLSX_MIME } from "../../xlsx";
import { importInChunks } from "@/lib/import/chunked-import";
import { TONE_CLASS, TONE_TEXT } from "@/lib/ui/tone";
import { UI_FEEDBACK, UI_ICON, UI_ROW, UI_STACK, UI_TABLE, UI_TEXT } from "@/design-tokens";

interface PreviewRow {
  candidate: PilgrimImportCandidate;
  errors: string[];
  valid: boolean;
}

interface ImportPilgrimsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  group: DepartureGroupListItem;
  pricing: DepartureGroupPricing;
  /** Bookings already on the group — used to number generated references. */
  existingBookingCount: number;
}

/**
 * Pilgrim import in one dialog: upload → preview by booking → confirm.
 *
 * A spreadsheet of pilgrims is one row per person, but a booking is what holds
 * seats, money and a room preference, so the preview is grouped the way the
 * import will actually run: rows sharing a `booking_reference` become one
 * booking, and each becomes one row here.
 *
 * Validation runs twice on purpose. Here, `groupBookingSchema` shows exactly
 * which bookings will fail and why, plus the seat arithmetic the group can
 * actually absorb. On submit only the valid bookings are sent, and the Server
 * Action validates them again as the real gate.
 */
const ImportPilgrimsDialog = ({
  open,
  onOpenChange,
  group,
  pricing,
  existingBookingCount,
}: ImportPilgrimsDialogProps) => {
  const td = useTranslations("detail");
  const say = useDataLabel();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isImporting, startImport] = useTransition();
  const [progress, setProgress] = useState<{
    done: number;
    total: number;
  } | null>(null);

  const [fileName, setFileName] = useState<string | null>(null);
  const [headerError, setHeaderError] = useState<string | null>(null);
  const [candidates, setCandidates] = useState<PilgrimImportCandidate[]>([]);
  const [results, setResults] = useState<ImportBookingRowResult[] | null>(null);

  const reset = () => {
    setFileName(null);
    setHeaderError(null);
    setCandidates([]);
    setResults(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const close = () => {
    onOpenChange(false);
    reset();
  };

  const downloadTemplate = (format: "csv" | "xlsx") => {
    if (format === "xlsx") {
      downloadBinaryFile(
        `${group.groupCode}-pilgrim-import-template.xlsx`,
        matrixToXlsx(pilgrimImportTemplateMatrix(pricing), "Pilgrims"),
        XLSX_MIME,
      );
    } else {
      downloadTextFile(
        `${group.groupCode}-pilgrim-import-template.csv`,
        pilgrimImportTemplateCsv(pricing),
      );
    }
    toast.add({
      title: say("Template downloaded"),
      description:
        say("One row per pilgrim. Give a family the same booking_reference to keep them on one booking."),
    });
  };

  const handleFile = async (file: File) => {
    setResults(null);
    setFileName(file.name);

    try {
      const rows = await readSpreadsheetFile(file);
      const { candidates: mapped, headerError: error } =
        buildPilgrimImportCandidates(rows, {
          departureGroupId: group.id,
          groupCode: group.groupCode,
          pricing,
          existingBookingCount,
        });
      setHeaderError(error);
      setCandidates(mapped);
      if (!error && mapped.length === 0) {
        setHeaderError(say("The file has a header row but no pilgrim rows."));
      }
    } catch (error) {
      setHeaderError(
        error instanceof Error
          ? error.message
          : say("That file could not be read as a spreadsheet."),
      );
      setCandidates([]);
    }
  };

  const onFileChosen = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) void handleFile(file);
  };

  /**
   * Preview rows: mapping errors, schema errors, and a running seat check — a
   * booking that would push the group past its remaining capacity is flagged
   * here rather than left to fail server-side half-way through the file. Seats
   * are counted in file order, which is the order the import will run in.
   *
   * Duplicate references need no check: rows sharing one are how a family shares
   * a booking, and the grouping has already merged them.
   */
  const previewRows = useMemo<PreviewRow[]>(() => {
    // Folded rather than a mutated loop variable, so each step's seat balance
    // is a value derived from the previous one instead of shared mutable state.
    const { rows } = candidates.reduce<{
      rows: PreviewRow[];
      seatsLeft: number;
    }>(
      (acc, candidate) => {
        const errors = [...candidate.mappingErrors];

        const parsed = groupBookingSchema.safeParse(candidate.payload);
        if (!parsed.success) {
          for (const issue of parsed.error.issues) {
            errors.push(issue.message);
          }
        }

        const consumesSeats =
          candidate.payload.bookingStatus !== "WAITLIST" &&
          candidate.payload.bookingStatus !== "CANCELLED";

        let seatsLeft = acc.seatsLeft;
        if (errors.length === 0 && consumesSeats) {
          if (candidate.payload.travellerCount > seatsLeft) {
            errors.push(
              td("seatsShort", { count: seatsLeft, group: group.groupCode, needed: candidate.payload.travellerCount }),
            );
          } else {
            seatsLeft -= candidate.payload.travellerCount;
          }
        }

        acc.rows.push({ candidate, errors, valid: errors.length === 0 });
        return { rows: acc.rows, seatsLeft };
      },
      { rows: [], seatsLeft: group.availableSeats },
    );
    return rows;
  }, [candidates, group.availableSeats, group.groupCode]);

  const validRows = previewRows.filter((row) => row.valid);
  const invalidCount = previewRows.length - validRows.length;
  const validTravellers = validRows.reduce(
    (sum, row) => sum + row.candidate.payload.travellerCount,
    0,
  );

  const runImport = () => {
    if (validRows.length === 0) return;

    startImport(async () => {
      // Sent in small batches so no single request runs long, and so a refusal
      // (usage limit, lost session) stops cleanly with the earlier rows reported.
      const outcome = await importInChunks(
        validRows.map((row) => row.candidate.payload),
        async (chunk) => {
          const result = await importGroupPilgrimsAction(chunk);
          return result.ok
            ? { ok: true as const, results: result.results }
            : { ok: false as const, error: result.error };
        },
        (row, offset) => ({
          ...row,
          bookingNumber: row.bookingNumber + offset,
        }),
        { onProgress: (done, total) => setProgress({ done, total }) },
      );
      setProgress(null);

      if (outcome.results.length > 0) setResults(outcome.results);
      const createdBookings = outcome.results.filter((row) => row.ok);
      const createdTravellers = createdBookings.reduce(
        (sum, row) => sum + row.travellerCount,
        0,
      );
      const summary = td("importedAcross", { count: createdTravellers, created: createdBookings.length, total: outcome.total });

      if (outcome.stoppedWith) {
        toast.add({
          title: say("Import stopped"),
          description: `${summary} ${outcome.stoppedWith}`,
        });
        return;
      }
      toast.add({ title: say("Import complete"), description: summary });
    });
  };

  const createdCount = results?.filter((row) => row.ok).length ?? 0;
  const createdTravellers =
    results
      ?.filter((row) => row.ok)
      .reduce((sum, row) => sum + row.travellerCount, 0) ?? 0;

  return (
    <Dialog open={open} onOpenChange={(next) => (next ? undefined : close())}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{say("Import Pilgrims")}</DialogTitle>
          <DialogDescription>
            {say("Upload an Excel (.xlsx) or CSV file of pilgrims for")}{" "}
            {group.groupName}{say(". Rows sharing a")}{" "}
            <span className="tabular-nums">booking_reference</span>{" "}{say("become one booking; a blank reference becomes a booking of its own. Each booking is created exactly as the Add Booking form would create it.")}
          </DialogDescription>
        </DialogHeader>

        {/* Phase 3: results */}
        {results ? (
          <div className={UI_STACK.md}>
            <div
              className={`flex items-center gap-2 rounded-sm px-3 py-2.5 text-sm ${TONE_CLASS.success}`}
            >
              <CheckCircle2 className={UI_ICON.md} />
              {createdTravellers}{" "}{say("pilgrim")}{createdTravellers === 1 ? "" : "s"}{" "}
              {say("added across")}{" "}{createdCount}{" "}{say("booking")}
              {createdCount === 1 ? "" : "s"}.
            </div>
            {results.some((row) => !row.ok) && (
              <div className="max-h-60 overflow-y-auto custom-scroll rounded-sm border border-border/40">
                <Table>
                  <TableHeader>
                    <TableRow className={UI_TABLE.headerRow}>
                      {["Booking", "Contact", "Result"].map((label) => (
                        <TableHead
                          key={label}
                          className={UI_TABLE.headCompact}
                        >
                          {label}
                        </TableHead>
                      ))}
                    </TableRow>
                  </TableHeader>
                  <TableBody className={UI_TABLE.body}>
                    {results
                      .filter((row) => !row.ok)
                      .map((row) => (
                        <TableRow key={row.bookingNumber}>
                          <TableCell className={`${UI_TEXT.number} px-3 py-2`}>
                            {row.bookingReference}
                          </TableCell>
                          <TableCell className={`${UI_TEXT.meta} px-3 py-2`}>
                            {row.primaryContactName}
                          </TableCell>
                          <TableCell className={`${UI_TEXT.error} px-3 py-2`}>
                            {row.error}
                          </TableCell>
                        </TableRow>
                      ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </div>
        ) : (
          <div className={UI_STACK.md}>
            {/* Upload row */}
            <div className={UI_ROW.actions}>
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,.txt,.xlsx,text/csv,text/plain,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                onChange={onFileChosen}
                className="hidden"
              />
              <Button
                variant="secondary"
                onClick={() => fileInputRef.current?.click()}
              >
                <Upload />{" "}
                {fileName ? say("Choose Another File") : say("Choose Excel or CSV File")}
              </Button>
              <DropdownMenu>
                <DropdownMenuTrigger
                  render={
                    <Button variant="outline_without_border">
                      <Download />{" "}{say("Download Template")}
                    </Button>
                  }
                />
                <DropdownMenuContent align="start">
                  <DropdownMenuItem onClick={() => downloadTemplate("xlsx")}>
                    {say("Excel template (.xlsx)")}
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => downloadTemplate("csv")}>
                    {say("CSV template (.csv)")}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
              {fileName && (
                <span className={`${UI_TEXT.meta} truncate max-w-40`}>
                  {fileName}
                </span>
              )}
            </div>

            {/* Empty state / column help */}
            {!fileName && (
              <div className="rounded-md border border-dashed border-border/60 px-4 py-6 mt-5 text-center">
                <FileUp className="size-6 text-muted-foreground/60 mx-auto" />
                <p className={`${UI_TEXT.bodyStrong} mt-2`}>
                  {say("Upload an Excel or CSV file to preview it here")}
                </p>
                <p className={`${UI_TEXT.meta} mt-1 max-w-md mx-auto`}>
                  {say("Required column:")}{" "}
                  <span className="tabular-nums">full_name</span>{say(". Room type, status and price fall back to this group's current pricing, and a contact number comes from")}{" "}
                  <span className="tabular-nums">primary_contact_phone</span>{" "}{say("or")}{" "}
                  <span className="tabular-nums">phone</span>.
                </p>
                <p className={`${UI_TEXT.numberMuted} mt-2`}>
                  {group.availableSeats}{" "}{say("seat")}
                  {group.availableSeats === 1 ? "" : "s"}{" "}{say("available")}
                </p>
              </div>
            )}

            {headerError && (
              <div className={UI_FEEDBACK.errorBanner}>
                <TriangleAlert className={UI_ICON.lead} />
                <span>{headerError}</span>
              </div>
            )}

            {/* Preview */}
            {previewRows.length > 0 && (
              <>
                <div className="flex flex-wrap items-center gap-3 text-xs">
                  <span
                    className={`inline-flex items-center gap-1.5 ${TONE_TEXT.success}`}
                  >
                    <CheckCircle2 className={UI_ICON.sm} />
                    {validRows.length}{" "}{say("booking")}
                    {validRows.length === 1 ? "" : "s"}{" "}{say("ready (")}{validTravellers}{" "}
                    {say("pilgrim")}{validTravellers === 1 ? "" : "s"})
                  </span>
                  {invalidCount > 0 && (
                    <span className="inline-flex items-center gap-1.5 text-destructive">
                      <CircleAlert className={UI_ICON.sm} />
                      {invalidCount}{" "}{say("with errors")}
                    </span>
                  )}
                  <span className="text-muted-foreground tabular-nums">
                    {group.availableSeats}{" "}{say("seat")}
                    {group.availableSeats === 1 ? "" : "s"}{" "}{say("available")}
                  </span>
                </div>

                <div className="max-h-72 overflow-y-auto custom-scroll rounded-sm border border-border/40">
                  <Table>
                    <TableHeader>
                      <TableRow className={UI_TABLE.headerRow}>
                        {[
                          "#",
                          "Booking",
                          "Travellers",
                          "Occupancy",
                          "Status",
                        ].map((label) => (
                          <TableHead
                            key={label}
                            className={UI_TABLE.headCompact}
                          >
                            {label}
                          </TableHead>
                        ))}
                      </TableRow>
                    </TableHeader>
                    <TableBody className={UI_TABLE.body}>
                      {previewRows.map((row) => (
                        <TableRow
                          key={row.candidate.bookingNumber}
                          className={cn(!row.valid && "bg-destructive/5")}
                        >
                          <TableCell className={`${UI_TEXT.numberMuted} px-3 py-2 align-top`}>
                            {row.candidate.bookingNumber}
                          </TableCell>
                          <TableCell className="px-3 py-2 align-top">
                            <p className={UI_TEXT.number}>
                              {row.candidate.payload.bookingReference}
                              {row.candidate.referenceGenerated && (
                                <span className={`${UI_TEXT.micro} ml-1.5 font-sans`}>
                                  {say("auto")}
                                </span>
                              )}
                            </p>
                            <p className={UI_TEXT.caption}>
                              {row.candidate.payload.primaryContactName ||
                                say("(no contact)")}
                            </p>
                          </TableCell>
                          <TableCell className="px-3 py-2 align-top">
                            <p className={UI_TEXT.number}>
                              {row.candidate.travellers.length}
                            </p>
                            <p className={`${UI_TEXT.caption} max-w-40 truncate`}>
                              {row.candidate.travellers
                                .map((traveller) => traveller.fullName || "—")
                                .join(", ")}
                            </p>
                          </TableCell>
                          <TableCell className={`${UI_TEXT.meta} px-3 py-2 align-top`}>
                            {
                              say(ROOM_TYPE_LABELS[
                                row.candidate.payload.roomOccupancyPreference
                              ])
                            }
                          </TableCell>
                          <TableCell className="px-3 py-2 align-top">
                            {row.valid ? (
                              <Badge
                                className={`${TONE_CLASS.success} border-none rounded-sm text-xs`}
                              >
                                {say("Ready")}
                              </Badge>
                            ) : (
                              <div className={UI_STACK.xxs}>
                                {row.errors.map((error, i) => (
                                  <span
                                    key={i}
                                    className={UI_TEXT.errorCaption}
                                  >
                                    {error}
                                  </span>
                                ))}
                              </div>
                            )}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </>
            )}
          </div>
        )}

        <DialogFooter>
          {results ? (
            <>
              <Button variant="outline" onClick={reset}>
                <RotateCcw />{" "}{say("Import Another File")}
              </Button>
              <Button onClick={close}>{say("Done")}</Button>
            </>
          ) : (
            <>
              <Button variant="ghost" onClick={close}>
                {say("Cancel")}
              </Button>
              <Button
                disabled={validRows.length === 0 || isImporting}
                onClick={runImport}
              >
                {isImporting && <Loader2 className="animate-spin" />}
                {isImporting && progress
                  ? td("importingProgress", { done: progress.done, total: progress.total })
                  : td("importPilgrims", { count: validTravellers })}
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default ImportPilgrimsDialog;
