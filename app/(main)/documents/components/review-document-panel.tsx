"use client";

import {
  AlertTriangle,
  ArrowLeft,
  Check,
  ExternalLink,
  FileText,
  Loader2,
  ScanSearch,
  Upload,
  X,
} from "lucide-react";
import { useProgressRouter as useRouter } from "@/hooks/use-progress-router";
import React, { useEffect, useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/shared/date-time-picker";
import { Field } from "@/components/shared/detail-field";
import { SheetFooter } from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { ToneBadge } from "@/components/ui/tone-badge";
import { toast } from "@/components/ui/toast";

import {
  createReviewDownloadUrlAction,
  getLatestAnalysisAction,
  getReviewHistoryAction,
  runAiScanAction,
  updateExpiryAction,
  verifyDocumentAction,
} from "../actions";
import type {
  DocumentAiAnalysisRow,
  DocumentCapabilities,
  DocumentListItem,
  DocumentReviewEventRow,
} from "../types";
import {
  AI_VERDICT_LABELS,
  AI_VERDICT_TONES,
  STAGE_LABELS,
  STATUS_LABELS,
  documentTypeLabel,
  formatDate,
  statusToneFor,
} from "../utils";
import { cn } from "@/lib/utils";
import { TONE_CLASS, TONE_TEXT } from "@/lib/ui/tone";
import { UI_PANEL, UI_ROW, UI_STACK, UI_TEXT } from "@/design-tokens";
import AssignReviewerDialog from "./assign-reviewer-dialog";
import RequestReworkDialog from "./request-rework-dialog";
import UploadDocumentDialog from "./upload-document-dialog";

import { displayActorName } from "@/lib/agent/identity";
import { confidencePercent } from "@/lib/data/documents/documents";
/** `full_name` and `AI_ANALYSED` read as "Full name" and "AI analysed". */
function sentenceCase(code: string): string {
  const words = code
    .toLowerCase()
    .replace(/_/g, " ")
    .replace(/\bai\b/g, "AI");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

const CHECK_MARKS = {
  PASS: { icon: Check, tone: "success", label: "Passed" },
  WARN: { icon: AlertTriangle, tone: "warning", label: "Warning" },
  FAIL: { icon: X, tone: "danger", label: "Failed" },
} as const;

/** An upload stored under generated ids is named after what it is instead. */
function fileLabel(item: DocumentListItem): string {
  const name = item.fileName;
  if (name && !/[0-9a-f]{8}-[0-9a-f]{4}-/i.test(name)) return name;
  const extension = name?.match(/\.([a-z0-9]+)$/i)?.[1];
  return `${documentTypeLabel(item.documentType)} file${extension ? ` (${extension.toUpperCase()})` : ""}`;
}

interface ReviewDocumentPanelProps {
  item: DocumentListItem;
  can: DocumentCapabilities;
  aiConfigured: boolean;
  /** Returns to the list, where the two cannot sit side by side. */
  onBack: () => void;
}

/** One document's details and actions. Key it by document, so nothing carries over to the next. */
const ReviewDocumentPanel = ({
  item,
  can,
  aiConfigured,
  onBack,
}: ReviewDocumentPanelProps) => {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [analysis, setAnalysis] = useState<DocumentAiAnalysisRow | null>(null);
  const [history, setHistory] = useState<DocumentReviewEventRow[]>([]);
  const [loadingSide, setLoadingSide] = useState(true);
  const [overrideReason, setOverrideReason] = useState("");
  const [reworkOpen, setReworkOpen] = useState(false);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [assignOpen, setAssignOpen] = useState(false);
  const [expiryDraft, setExpiryDraft] = useState(item.expiresAt ?? "");

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      getLatestAnalysisAction(item.documentId),
      getReviewHistoryAction(item.documentId),
    ]).then(([a, h]) => {
      if (cancelled) return;
      setAnalysis(a);
      setHistory(h);
      setLoadingSide(false);
    });
    return () => {
      cancelled = true;
    };
  }, [item]);

  const openFile = () => {
    if (!item.filePath) return;
    const tab = window.open("", "_blank");
    if (tab) tab.opener = null;
    startTransition(async () => {
      const link = await createReviewDownloadUrlAction(item.documentId);
      if (!link.ok) {
        tab?.close();
        toast.add({ title: "Could not open", description: link.error });
        return;
      }
      if (tab) tab.location.replace(link.url);
      else window.open(link.url, "_blank", "noopener,noreferrer");
    });
  };

  const runScan = () => {
    startTransition(async () => {
      const result = await runAiScanAction(item.documentId);
      if (!result.ok) {
        toast.add({
          title: "Scan could not complete",
          description: result.error,
        });
        return;
      }
      toast.add({ title: "AI scan complete" });
      const [a, h] = await Promise.all([
        getLatestAnalysisAction(item.documentId),
        getReviewHistoryAction(item.documentId),
      ]);
      setAnalysis(a);
      setHistory(h);
    });
  };

  const verify = () => {
    const isOverriding =
      item.aiVerdict === "WARNING" || item.aiVerdict === "BLOCKED";
    if (isOverriding && !overrideReason.trim()) {
      toast.add({
        title: "Reason required",
        description: "Explain why you are verifying anyway.",
      });
      return;
    }
    startTransition(async () => {
      const result = await verifyDocumentAction({
        documentId: item.documentId,
        overrideReason: overrideReason.trim() || undefined,
      });
      if (!result.ok) {
        toast.add({ title: "Could not verify", description: result.error });
        return;
      }
      toast.add({ title: "Document verified", description: item.fullName });
    });
  };

  const saveExpiry = () => {
    startTransition(async () => {
      const result = await updateExpiryAction({
        documentId: item.documentId,
        expiresAt: expiryDraft || null,
      });
      if (!result.ok) {
        toast.add({ title: "Could not save", description: result.error });
        return;
      }
      toast.add({ title: "Expiry saved" });
    });
  };

  const isOverriding =
    (item.aiVerdict === "WARNING" || item.aiVerdict === "BLOCKED") &&
    item.status !== "VERIFIED";
  const mayVerify = can.verifyDocuments && item.status === "SUBMITTED";

  const mayRework = can.requestRework && item.status === "SUBMITTED";
  const mayUpload =
    can.uploadOnBehalf &&
    (item.status === "NOT_SUBMITTED" || item.status === "REJECTED");
  // Copilot reads the file, so there is nothing to show without one.
  const showCopilot = Boolean(item.filePath || analysis);
  const section =
    "flex flex-col gap-4 border-b border-border/40 px-5 py-6 last:border-b-0";

  return (
    <>
      <div className="flex items-start gap-2 border-b border-border/40 px-5 py-4">
        <Button
          variant="ghost"
          size="icon-sm"
          className="-ml-2 md:hidden"
          onClick={onBack}
          aria-label="All documents"
        >
          <ArrowLeft />
        </Button>
        <div className={cn(UI_STACK.xxs, "min-w-0 flex-1")}>
          <h2 className="text-base font-semibold text-foreground">
            {item.name}
          </h2>
          <p className={UI_TEXT.meta}>
            {item.groupName} ·{" "}
            {item.daysToDeparture >= 0
              ? `Departs in ${item.daysToDeparture} days`
              : "Departed"}
          </p>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto custom-scroll">
        <section className={section}>
          <div className={UI_ROW.split}>
            <h3 className={UI_TEXT.bodyStrong}>Document</h3>
            <ToneBadge
              tone={statusToneFor(item)}
              label={STATUS_LABELS[item.status] ?? item.status}
            />
          </div>
          <div className={cn(UI_PANEL.summary, UI_ROW.split)}>
            <div className={cn(UI_ROW.default, "min-w-0")}>
              <FileText className="size-4 shrink-0 text-muted-foreground" />
              <div className={cn(UI_STACK.xxs, "min-w-0")}>
                <p className={cn(UI_TEXT.bodyStrong, "truncate")}>
                  {item.filePath ? fileLabel(item) : "No file received"}
                </p>
                <p className={UI_TEXT.meta}>
                  {item.filePath
                    ? item.submittedAt
                      ? `Received ${formatDate(item.submittedAt)}`
                      : "On file"
                    : "Nothing has been uploaded for this requirement."}
                </p>
              </div>
            </div>
            {item.filePath && can.viewDocumentFile && (
              <Button
                size="sm"
                variant="ghost"
                onClick={openFile}
                disabled={isPending}
                className={"text-primary!"}
              >
                <ExternalLink /> Open
              </Button>
            )}
          </div>
          {item.status === "REJECTED" && item.rejectionReason && (
            <p className={UI_TEXT.error}>Sent back: {item.rejectionReason}</p>
          )}
        </section>

        <section className={section}>
          <h3 className={UI_TEXT.bodyStrong}>Requirement</h3>
          <dl className="grid grid-cols-2 gap-x-6 gap-y-5">
            <Field label="Type" value={documentTypeLabel(item.documentType)} />
            <Field
              label="Required stage"
              value={STAGE_LABELS[item.requiredByStage] ?? item.requiredByStage}
            />
            <Field label="Due" value={formatDate(item.dueAt)} />
            <Field
              label="Reviewer"
              value={
                <span className={UI_ROW.default}>
                  {item.assignedToName ?? "Unassigned"}
                  {can.assignReviewer && (
                    <Button
                      variant="ghost"
                      size="xs"
                      onClick={() => setAssignOpen(true)}
                    >
                      {item.assignedToName ? "Change" : "Assign"}
                    </Button>
                  )}
                </span>
              }
            />
            <Field
              label="Visible in portal"
              value={item.visibleInPortal ? "Yes" : "No"}
            />
            {item.status === "VERIFIED" && (
              <Field
                label="Verified"
                value={[
                  formatDate(item.verifiedAt),
                  item.verifiedByName && displayActorName(item.verifiedByName),
                ]
                  .filter(Boolean)
                  .join(" · ")}
              />
            )}
          </dl>
          {item.notes && <p className={UI_PANEL.note}>{item.notes}</p>}
        </section>

        <section className={section}>
          <h3 className={UI_TEXT.bodyStrong}>Expiry</h3>
          {can.verifyDocuments ? (
            <>
              <DatePicker
                label="Expiry date"
                value={expiryDraft}
                onChange={setExpiryDraft}
                placeholder="No expiry date"
              />
              {expiryDraft !== (item.expiresAt ?? "") && (
                <Button
                  size="sm"
                  variant="secondary"
                  className="self-end"
                  onClick={saveExpiry}
                  disabled={isPending}
                >
                  Save expiry
                </Button>
              )}
            </>
          ) : (
            <p className={UI_TEXT.body}>{formatDate(item.expiresAt)}</p>
          )}
        </section>

        {showCopilot && (
          <section className={section}>
            <div className={UI_ROW.split}>
              <h3 className={UI_TEXT.bodyStrong}>Manasik Copilot review</h3>
              {can.runAiScan && item.filePath && (
                <Button
                  variant="ghost"
                  size="xs"
                  onClick={runScan}
                  disabled={isPending || !aiConfigured}
                >
                  {isPending ? (
                    <Loader2 className="animate-spin" />
                  ) : (
                    <ScanSearch />
                  )}{" "}
                  {analysis ? "Re-scan" : "Run scan"}
                </Button>
              )}
            </div>
            {loadingSide ? (
              <p className={UI_TEXT.meta}>Loading…</p>
            ) : !analysis ? (
              <p className={UI_TEXT.meta}>
                {aiConfigured
                  ? "No findings for this file yet."
                  : "Manasik Copilot is not configured for this environment."}
              </p>
            ) : (
              <div className="flex flex-col gap-5">
                <div className={UI_STACK.sm}>
                  <div className={UI_ROW.default}>
                    <ToneBadge
                      tone={AI_VERDICT_TONES[analysis.verdict] ?? "neutral"}
                      label={
                        AI_VERDICT_LABELS[analysis.verdict] ?? analysis.verdict
                      }
                    />
                    {analysis.confidence !== null && (
                      <span className={UI_TEXT.meta}>
                        {Math.round(confidencePercent(analysis.confidence))}% confidence
                      </span>
                    )}
                  </div>
                  {analysis.detected_type && (
                    <p className={UI_TEXT.meta}>
                      Read as {documentTypeLabel(analysis.detected_type)}
                      {analysis.type_confidence !== null
                        ? ` · ${Math.round(confidencePercent(analysis.type_confidence))}% sure`
                        : ""}
                    </p>
                  )}
                </div>
                {Object.keys(analysis.extracted).length > 0 && (
                  <dl className="divide-y divide-border/40 rounded-sm bg-muted/40 px-4">
                    {Object.entries(analysis.extracted).map(([k, v]) => (
                      <div
                        key={k}
                        className="grid grid-cols-[9rem_1fr] gap-4 py-2.5 text-xs leading-relaxed"
                      >
                        <dt className="text-muted-foreground">
                          {sentenceCase(k)}
                        </dt>
                        <dd className="text-right text-foreground wrap-break-word">
                          {String(v)}
                        </dd>
                      </div>
                    ))}
                  </dl>
                )}
                {analysis.checks.length > 0 && (
                  <ul className="flex flex-col gap-4">
                    {analysis.checks.map((c) => {
                      const mark = CHECK_MARKS[c.outcome];
                      return (
                        <li key={c.code} className="flex items-start gap-3">
                          <mark.icon
                            className={cn(
                              "mt-0.5 size-4 shrink-0",
                              TONE_TEXT[mark.tone],
                            )}
                            aria-label={mark.label}
                          />
                          <div className={cn(UI_STACK.xs, "min-w-0")}>
                            <p className={UI_TEXT.bodyStrong}>{c.label}</p>
                            {c.detail && (
                              <p className="text-xs leading-relaxed text-muted-foreground">
                                {c.detail}
                              </p>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
                {analysis.recommendation_reason && (
                  <div
                    className={cn(UI_PANEL.summary, UI_STACK.xs, "px-4 py-3")}
                  >
                    <p className={UI_TEXT.label}>
                      Recommendation
                      {analysis.recommended_action
                        ? `: ${sentenceCase(analysis.recommended_action)}`
                        : ""}
                    </p>
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      {analysis.recommendation_reason}
                    </p>
                  </div>
                )}
                {analysis.status === "FAILED" && analysis.error_message && (
                  <p className={UI_TEXT.error}>{analysis.error_message}</p>
                )}
              </div>
            )}
          </section>
        )}

        {history.length > 0 && (
          <section className={section}>
            <h3 className={UI_TEXT.bodyStrong}>History</h3>
            <ul className="flex flex-col divide-y divide-border/30">
              {history.map((e) => (
                <li
                  key={e.id}
                  className={cn(UI_STACK.xs, "py-3 first:pt-0 last:pb-0")}
                >
                  <p className={UI_TEXT.body}>
                    {sentenceCase(e.action)} · {displayActorName(e.actor_name)}
                  </p>
                  <p className={UI_TEXT.meta}>
                    {new Date(e.created_at).toLocaleString()}
                    {e.note ? ` — ${e.note}` : ""}
                  </p>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>

      {isOverriding && mayVerify && (
        <div
          className={cn(
            "mx-5 mb-3 flex items-start gap-2.5 rounded-sm p-3",
            TONE_CLASS.warning,
          )}
        >
          <AlertTriangle
            className={cn("size-4 shrink-0 mt-0.5", TONE_TEXT.warning)}
          />
          <div className="flex-1 flex flex-col gap-1.5">
            <p className={cn("text-xs", TONE_TEXT.warning)}>
              This document has an AI{" "}
              {item.aiVerdict === "BLOCKED" ? "block" : "warning"}. Verifying it
              requires a reason.
            </p>
            <Textarea
              value={overrideReason}
              onChange={(e) => setOverrideReason(e.target.value)}
              rows={2}
              placeholder="Reason for override…"
            />
          </div>
        </div>
      )}

      {(mayVerify || mayRework || mayUpload) && (
        <SheetFooter className="flex-row flex-wrap gap-2">
          {mayRework && (
            <Button variant="destructive" onClick={() => setReworkOpen(true)}>
              Reject
            </Button>
          )}
          {mayRework && (
            <Button
              variant="outline_without_border"
              onClick={() => setReworkOpen(true)}
            >
              Request Better Copy
            </Button>
          )}
          {mayVerify && (
            <Button onClick={verify} disabled={isPending}>
              {isPending && <Loader2 className="animate-spin" />}{" "}
              {isOverriding ? "Verify anyway" : "Verify Document"}
            </Button>
          )}
          {mayUpload && (
            <Button onClick={() => setUploadOpen(true)}>
              <Upload /> Upload Document
            </Button>
          )}
        </SheetFooter>
      )}

      {/* Their typing is not the sheet's to guard. */}
      <div className="contents" onInput={(event) => event.stopPropagation()}>
        <RequestReworkDialog
          item={item}
          open={reworkOpen}
          onClose={() => setReworkOpen(false)}
          onDone={() => {
            setReworkOpen(false);
            router.refresh();
          }}
        />
        <UploadDocumentDialog
          documents={[item]}
          preselected={item}
          open={uploadOpen}
          onClose={() => setUploadOpen(false)}
        />
        <AssignReviewerDialog
          documentIds={[item.documentId]}
          itemsLabel={`${item.name} — ${item.fullName}`}
          currentAssignee={item.assignedToName}
          open={assignOpen}
          onClose={() => setAssignOpen(false)}
        />
      </div>
    </>
  );
};

export default ReviewDocumentPanel;
