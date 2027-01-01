"use client";

import { useDataLabel } from "@/lib/i18n/use-data-label";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { toast } from "@/components/ui/toast";
import type { CreateLeadInput } from "@/lib/data/leads/leads";
import { AlertTriangle, CheckCircle2, Download, Import, Upload } from "lucide-react";
import React, { useRef, useState } from "react";

import type { StaffRow } from "@/lib/types/leads";
import type { LeadListItem, LeadPackageRow } from "../types";
import {
  downloadTextFile,
  importTemplateCsv,
  matrixToLeadInputs,
  parseCsv,
  type ImportPreview,
} from "../csv";
import { TONE_TEXT } from "@/lib/ui/tone";
import { cn } from "@/lib/utils";
import { UI_DIALOG, UI_ICON, UI_ROW, UI_STACK, UI_TEXT } from "@/design-tokens";

interface ImportLeadsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  existingLeads: LeadListItem[];
  defaultAssigneeId: string;
  defaultAssigneeName: string;
  packages: LeadPackageRow[];
  staffOptions: StaffRow[];
  onImport: (rows: CreateLeadInput[]) => void;
}

const MAX_BYTES = 2 * 1024 * 1024;

/**
 * CSV import. Parsing and validation happen entirely in the browser and the
 * result is shown as a preview before anything is written, so an operator sees
 * every bad row at once rather than discovering them one failed import later.
 */
const ImportLeadsDialog = ({
  open,
  onOpenChange,
  existingLeads,
  defaultAssigneeId,
  defaultAssigneeName,
  packages,
  staffOptions,
  onImport,
}: ImportLeadsDialogProps) => {
  const say = useDataLabel();
  const fileInput = useRef<HTMLInputElement>(null);
  const [filename, setFilename] = useState<string | null>(null);
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [fatal, setFatal] = useState<string | null>(null);

  const reset = () => {
    setFilename(null);
    setPreview(null);
    setFatal(null);
    if (fileInput.current) fileInput.current.value = "";
  };

  const close = () => {
    reset();
    onOpenChange(false);
  };

  const readFile = async (file: File) => {
    if (file.size > MAX_BYTES) {
      setFatal("That file is larger than 2 MB. Split it and import in batches.");
      return;
    }

    try {
      const text = await file.text();
      const matrix = parseCsv(text);
      const existingMobiles = new Map(
        existingLeads.map((lead) => [lead.mobileRaw, lead.reference]),
      );
      setPreview(
        matrixToLeadInputs(matrix, {
          existingMobiles,
          defaultAssigneeId,
          defaultAssigneeName,
          packages,
          staffOptions,
        }),
      );
      setFilename(file.name);
      setFatal(null);
    } catch {
      setFatal("That file could not be read as CSV.");
    }
  };

  const confirm = () => {
    if (!preview || preview.rows.length === 0) return;
    onImport(preview.rows);
    close();
  };

  const ready = preview !== null && preview.rows.length > 0;

  return (
    <Dialog open={open} onOpenChange={(next) => (next ? onOpenChange(true) : close())}>
      <DialogContent className={UI_DIALOG.xl}>
        <DialogHeader>
          <DialogTitle className={UI_ROW.default}>
            <Import className={`${UI_ICON.md} text-primary`} />{" "}{say("Import leads")}
          </DialogTitle>
          <DialogDescription>
            {say("Upload a CSV with at least a")}{" "}<strong>{say("Full Name")}</strong>{" "}{say("and a")}{" "}
            <strong>{say("Mobile")}</strong>{" "}{say("column. The file is checked in your browser, then the rows you confirm are saved to the CRM.")}
          </DialogDescription>
        </DialogHeader>

        <div className={UI_STACK.md}>
          <div className={UI_ROW.actions}>
            <input
              ref={fileInput}
              type="file"
              accept=".csv,text/csv"
              className="sr-only"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) void readFile(file);
              }}
            />
            <Button variant="secondary" onClick={() => fileInput.current?.click()}>
              <Upload />{" "}{say("Choose CSV")}
            </Button>
            <Button
              variant="ghost"
              onClick={() =>
                downloadTextFile("leads-import-template.csv", importTemplateCsv())
              }
            >
              <Download />{" "}{say("Download template")}
            </Button>
            {filename && (
              <span className={`${UI_TEXT.meta} truncate`}>
                {filename}
              </span>
            )}
          </div>

          {fatal && (
            <Card className="p-3 gap-1 border-destructive/30 bg-destructive/5">
              <p
                role="alert"
                className={`${UI_ROW.icon} ${UI_TEXT.error} font-medium`}
              >
                <AlertTriangle className={UI_ICON.sm} />
                {fatal}
              </p>
            </Card>
          )}

          {preview && (
            <Card className="p-3 gap-2 max-h-72 overflow-y-auto custom-scroll">
              <p className={`${UI_ROW.icon} text-sm font-semibold`}>
                {ready ? (
                  <CheckCircle2 className={cn("size-4", TONE_TEXT.success)} />
                ) : (
                  <AlertTriangle className={cn("size-4", TONE_TEXT.warning)} />
                )}
                {preview.rows.length}{" "}{say("lead")}
                {preview.rows.length === 1 ? "" : "s"}{" "}{say("ready to import")}
              </p>

              {preview.duplicates.length > 0 && (
                <div className={UI_TEXT.meta}>
                  <p className={cn("font-medium", TONE_TEXT.warning)}>
                    {preview.duplicates.length}{" "}{say("row")}
                    {preview.duplicates.length === 1 ? "" : "s"}{" "}{say("skipped as duplicates:")}
                  </p>
                  <ul className="list-disc ps-4 mt-1 space-y-0.5">
                    {preview.duplicates.slice(0, 8).map((duplicate) => (
                      <li key={`${duplicate.row}-${duplicate.name}`}>
                        {say("Row")}{" "}{duplicate.row}: {duplicate.name}{" "}{say("already exists as")}{" "}
                        {duplicate.existingReference}
                      </li>
                    ))}
                    {preview.duplicates.length > 8 && (
                      <li>{say("…and")}{" "}{preview.duplicates.length - 8}{" "}{say("more")}</li>
                    )}
                  </ul>
                </div>
              )}

              {preview.issues.length > 0 && (
                <div className={UI_TEXT.meta}>
                  <p className="font-medium text-destructive">
                    {preview.issues.length}{" "}{say("issue")}
                    {preview.issues.length === 1 ? "" : "s"}:
                  </p>
                  <ul className="list-disc ps-4 mt-1 space-y-0.5">
                    {preview.issues.slice(0, 8).map((issue, index) => (
                      <li key={`${issue.row}-${index}`}>
                        {say("Row")}{" "}{issue.row}: {issue.message}
                      </li>
                    ))}
                    {preview.issues.length > 8 && (
                      <li>{say("…and")}{" "}{preview.issues.length - 8}{" "}{say("more")}</li>
                    )}
                  </ul>
                </div>
              )}

              {ready && (
                <ul className={`${UI_TEXT.meta} mt-1 space-y-0.5`}>
                  {preview.rows.slice(0, 5).map((row, index) => (
                    <li key={`${row.mobile}-${index}`}>
                      {row.fullName} · +94 {row.mobile}
                    </li>
                  ))}
                  {preview.rows.length > 5 && (
                    <li>{say("…and")}{" "}{preview.rows.length - 5}{" "}{say("more")}</li>
                  )}
                </ul>
              )}
            </Card>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={close}>
            {say("Cancel")}
          </Button>
          <Button
            disabled={!ready}
            onClick={() => {
              if (!ready) {
                toast.add({
                  title: say("Nothing to import"),
                  description: say("No valid rows were found in that file."),
                });
                return;
              }
              confirm();
            }}
          >
            <Import />{" "}{say("Import")}{" "}{preview?.rows.length ?? 0}{" "}{say("lead")}
            {preview?.rows.length === 1 ? "" : "s"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default ImportLeadsDialog;
