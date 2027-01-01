"use client";

import { useTranslations } from "next-intl";
import { useDataLabel } from "@/lib/i18n/use-data-label";
import { AlertTriangle, Eye, Loader2, RefreshCw, TriangleAlert } from "lucide-react";
import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import { UI_DIALOG, UI_FEEDBACK, UI_ICON, UI_STACK, UI_TEXT } from "@/design-tokens";
import { useResetOnOpen } from "@/hooks/use-reset-on-open";
import { TONE_TEXT } from "@/lib/ui/tone";
import { cn } from "@/lib/utils";

import { analysePilgrimVisaAction, approveVisaAction } from "../../actions";
import type { DepartureGroupManifestRow } from "../../types";

/** Where a person reads the AI check of an uploaded visa and approves it. */
const ReviewVisaDialog = ({
  row,
  departureGroupId,
  open,
  onViewFile,
  onClose,
}: {
  row: DepartureGroupManifestRow | null;
  departureGroupId: string;
  open: boolean;
  onViewFile: (path: string) => void;
  onClose: () => void;
}) => {
  const td = useTranslations("detail");
  const say = useDataLabel();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState("");

  useResetOnOpen(open, row?.id ?? "", () => {
    setError(null);
    setNote("");
  });

  if (!row) return null;

  const checkedAt = row.visaAiStatus === "COMPLETE" ? row.visaAiAnalyzedAt : null;
  const issues = row.visaAiIssues ?? [];
  const needsNote = issues.some((issue) => issue.severity !== "INFO");

  const runCheck = () => {
    setError(null);
    startTransition(async () => {
      const result = await analysePilgrimVisaAction(departureGroupId, row.id);
      if (!result.ok) setError(result.error ?? say("The AI check could not run."));
    });
  };

  const approve = () => {
    if (!checkedAt) return;
    setError(null);
    startTransition(async () => {
      const result = await approveVisaAction({
        id: row.id,
        departureGroupId,
        checkedAt,
        note,
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      toast.add({ title: say("Visa approved"), description: td("visaApprovedFor", { name: result.fullName }) });
      onClose();
    });
  };

  return (
    <Dialog open={open} busy={isPending} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className={UI_DIALOG.md}>
        <DialogHeader>
          <DialogTitle>{say("Review visa")}</DialogTitle>
          <DialogDescription>
            {row.fullName}{" "}{say("· Visa")}{" "}{row.visaId}{say(". Open the file and compare it before approving.")}
          </DialogDescription>
        </DialogHeader>

        <div className={UI_STACK.card}>
          {row.visaFilePath && (
            <Button variant="outline" size="sm" onClick={() => onViewFile(row.visaFilePath!)}>
              <Eye className={UI_ICON.sm} />{" "}{say("View visa file")}
            </Button>
          )}

          {!checkedAt ? (
            <p className={UI_TEXT.bodyMuted}>
              {row.visaAiError ?? say("The AI check has not run yet.")}{" "}{say("It has to complete before this visa can be approved.")}
            </p>
          ) : issues.length === 0 ? (
            <p className={UI_TEXT.body}>{say("The AI check found no problems.")}</p>
          ) : (
            <ul className="flex max-h-64 flex-col gap-2 overflow-y-auto text-sm">
              {issues.map((issue, index) => (
                <li key={`${issue.code}-${index}`} className="flex gap-2">
                  <AlertTriangle
                    className={cn(
                      "mt-0.5 size-3.5 shrink-0",
                      issue.severity === "CRITICAL" ? "text-destructive" : TONE_TEXT.warning,
                    )}
                  />
                  <span>{issue.message}</span>
                </li>
              ))}
            </ul>
          )}

          {checkedAt && needsNote && (
            <div className={UI_STACK.field}>
              <span className={UI_TEXT.label}>
                {say("Why approve despite these?")}{" "}<span className="text-destructive">*</span>
              </span>
              <Textarea rows={2} value={note} onChange={(event) => setNote(event.target.value)} />
            </div>
          )}

          {error && (
            <div className={UI_FEEDBACK.errorBanner}>
              <TriangleAlert className={UI_ICON.lead} />
              <span>{error}</span>
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {say("Cancel")}
          </Button>
          {checkedAt ? (
            <Button disabled={isPending || (needsNote && !note.trim())} onClick={approve}>
              {isPending && <Loader2 className="animate-spin" />}
              {say("Approve visa")}
            </Button>
          ) : (
            <Button disabled={isPending} onClick={runCheck}>
              {isPending ? <Loader2 className="animate-spin" /> : <RefreshCw />}
              {say("Run AI check")}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default ReviewVisaDialog;
