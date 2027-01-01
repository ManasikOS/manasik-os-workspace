"use client";

import { useLocale } from "next-intl";
import { useTranslations } from "next-intl";
import { useDataLabel } from "@/lib/i18n/use-data-label";
import { useResetOnOpen } from "@/hooks/use-reset-on-open";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
  InputGroupTextarea,
} from "@/components/ui/input-group";
import { Separator } from "@/components/ui/separator";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { toast } from "@/components/ui/toast";
import {
  Ban,
  CalendarClock,
  CheckCircle2,
  FileText,
  Loader2,
  MinusCircle,
  TriangleAlert,
} from "lucide-react";
import React, { useState, useTransition } from "react";

import { updateReadinessItemAction } from "../../actions";
import {
  PersonChip,
  ReadinessItemStatusBadge,
} from "../../components/status-badges";
import type {
  DepartureGroupReadinessItem,
  ReadinessItemStatus,
} from "../../types";
import {
  READINESS_ITEM_STATUS_LABELS,
  formatDate,
  formatDateTime,
} from "../../utils";
import { DatePicker } from "@/components/shared/date-time-picker";
import { colomboDateTimeInput, colomboLocalDateTimeToIso } from "@/lib/date";
import { UI_FEEDBACK, UI_GRID, UI_ICON, UI_STACK, UI_TEXT } from "@/design-tokens";

interface ReadinessItemDrawerProps {
  item: DepartureGroupReadinessItem | null;
  canEdit: boolean;
  open: boolean;
  onClose: () => void;
}

const CATEGORY_LABELS: Record<string, string> = {
  FLIGHT: "Flight",
  HOTEL: "Hotel",
  TRANSPORT: "Transport",
  PAYMENT: "Payment",
  DOCUMENT: "Document",
  VISA: "Visa",
  ROOMING: "Rooming",
  GUIDE: "Guide",
  MANIFEST: "Manifest",
  CATERING: "Catering",
  OTHER: "Other",
};

const ROLE_LABELS: Record<string, string> = {
  ADMIN: "Admin",
  OPERATIONS: "Operations",
  VISA: "Visa",
  FINANCE: "Finance",
  GUIDE: "Guide",
  MARKETING: "Marketing",
};

const STATUS_OPTIONS: ReadinessItemStatus[] = [
  "NOT_STARTED",
  "IN_PROGRESS",
  "AT_RISK",
  "BLOCKED",
  "COMPLETE",
];

/** The agency's Colombo clock, whatever the computer's own time zone is. */
function toLocalInputValue(iso: string | null | undefined): string {
  return iso ? colomboDateTimeInput(iso) : "";
}

const fromLocalInputValue = colomboLocalDateTimeToIso;

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2">
      <span className={`${UI_TEXT.meta} shrink-0`}>{label}</span>
      <div className={`${UI_TEXT.body} text-right min-w-0`}>{value}</div>
    </div>
  );
}

/**
 * Focused editing for a single readiness requirement. Kept in a drawer so the
 * checklist stays a scannable table and long forms never render inline.
 *
 * Every field writes through one action, so the three quick verdicts in the
 * footer — complete, blocked, not required — are the same mutation as a manual
 * save and land on the activity trail identically. The group's readiness score
 * is derived from these rows on read, so it moves as soon as the page refreshes.
 */
const ReadinessItemDrawer = ({
  item,
  canEdit,
  open,
  onClose,
}: ReadinessItemDrawerProps) => {
  const locale = useLocale();
  const td = useTranslations("detail");
  const say = useDataLabel();
  const [isPending, startTransition] = useTransition();

  const [status, setStatus] = useState<ReadinessItemStatus>(
    item?.status ?? "NOT_STARTED",
  );
  const [assignedToName, setAssignedToName] = useState(
    item?.assignedToName ?? "",
  );
  const [dueAt, setDueAt] = useState(toLocalInputValue(item?.dueAt ?? null));
  const [evidenceUrl, setEvidenceUrl] = useState(item?.evidenceUrl ?? "");
  const [notes, setNotes] = useState(item?.notes ?? "");
  const [error, setError] = useState<string | null>(null);

  // The drawer stays mounted between opens (so it can animate), so the form
  // has to re-sync from `item` each time it opens rather than only on first
  // mount.
  useResetOnOpen(open, item?.id ?? "", () => {
    setStatus(item?.status ?? "NOT_STARTED");
    setAssignedToName(item?.assignedToName ?? "");
    setDueAt(toLocalInputValue(item?.dueAt ?? null));
    setEvidenceUrl(item?.evidenceUrl ?? "");
    setNotes(item?.notes ?? "");
    setError(null);
  });

  /**
   * Sends the edit. `overrides` lets the footer verdicts commit a status
   * without first requiring the operator to also press Save.
   */
  const submit = (
    overrides?: { status?: ReadinessItemStatus; required?: boolean },
    successTitle = "Requirement updated",
  ) => {
    setError(null);

    if (!item) return;

    const trimmedEvidence = evidenceUrl.trim();
    if (trimmedEvidence && !/^https?:\/\//i.test(trimmedEvidence)) {
      setError(say("Evidence must be a full URL starting with http:// or https://"));
      return;
    }

    const payload = {
      id: item.id,
      departureGroupId: item.departureGroupId,
      status: overrides?.status ?? status,
      assignedToName: assignedToName.trim() || null,
      dueAt: fromLocalInputValue(dueAt),
      evidenceUrl: trimmedEvidence || null,
      notes: notes.trim() || null,
      ...(overrides?.required !== undefined
        ? { required: overrides.required }
        : {}),
    };

    startTransition(async () => {
      const result = await updateReadinessItemAction(payload);
      if (!result.ok) {
        setError(result.error);
        return;
      }

      toast.add({
        title: successTitle,
        description: `${result.label} · ${READINESS_ITEM_STATUS_LABELS[result.status]}`,
      });
      onClose();
    });
  };

  /**
   * "Not Required" also clears the required flag in the same write — the server
   * refuses to park a required item otherwise, and asking the operator to flip
   * two things to express one decision is busywork.
   */
  const markNotRequired = () =>
    submit(
      { status: "NOT_REQUIRED", required: false },
      "Requirement marked not required",
    );

  return (
    <Sheet open={open} busy={isPending} onOpenChange={(next) => !next && onClose()}>
      <SheetContent
        side="right"
        className="data-[side=right]:sm:max-w-md w-full p-0 gap-0"
      >
        <SheetHeader>
          <SheetTitle className="text-xl pr-8">{say(item?.label ?? "")}</SheetTitle>
          <SheetDescription className="mt-1">
            {item && CATEGORY_LABELS[item.category]}{" "}{say("requirement ·")}{" "}
            {item?.required ? say("Required") : say("Optional")}
          </SheetDescription>
          <div className="mt-3">
            {item && <ReadinessItemStatusBadge value={item.status} />}
          </div>
        </SheetHeader>

        {item && (
          <div className="flex-1 overflow-y-auto custom-scroll px-4 py-4">
            <div className="divide-y divide-border/10">
              <Row
                label={say("Category")}
                value={
                  <Badge
                    variant="outline"
                    className={UI_TEXT.micro}
                  >
                    {say(CATEGORY_LABELS[item.category])}
                  </Badge>
                }
              />
              <Row
                label={say("Responsible role")}
                value={say(ROLE_LABELS[item.responsibleRole])}
              />
              <Row label={say("Due timing")} value={item.dueLabel} />
              <Row
                label={say("Linked template requirement")}
                value={
                  <span className={UI_TEXT.numberMuted}>
                    {item.sourceTemplateRequirementId ?? "Added manually"}
                  </span>
                }
              />
              {item.completedAt && (
                <Row
                  label={say("Completed")}
                  value={
                    <span className="text-xs">
                      {formatDateTime(item.completedAt, locale)}
                      {item.completedBy && (
                        <span className="block text-muted-foreground">
                          by {item.completedBy}
                        </span>
                      )}
                    </span>
                  }
                />
              )}
              {!canEdit && (
                <>
                  <Row
                    label={say("Assigned to")}
                    value={<PersonChip name={item.assignedToName} />}
                  />
                  <Row
                    label={say("Due date")}
                    value={
                      item.dueAt ? formatDate(item.dueAt, locale) : "Not date-bound"
                    }
                  />
                  <Row
                    label={say("Evidence")}
                    value={
                      item.evidenceUrl ? (
                        <a
                          href={item.evidenceUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="text-primary hover:underline inline-flex items-center gap-1"
                        >
                          <FileText className={UI_ICON.sm} />{" "}{say("View confirmation")}
                        </a>
                      ) : (
                        <span className="text-muted-foreground">
                          Not uploaded
                        </span>
                      )
                    }
                  />
                </>
              )}
            </div>

            {canEdit ? (
              <div className="flex flex-col mt-3 gap-6">
                <div className={UI_STACK.sm}>
                  <DropdownMenu>
                    <DropdownMenuTrigger>
                      <InputGroup>
                        <InputGroupAddon align={"block-start"}>
                          <InputGroupText>{say("Status")}</InputGroupText>
                        </InputGroupAddon>
                        <InputGroupInput
                          readOnly
                          value={say(READINESS_ITEM_STATUS_LABELS[status])}
                        />
                      </InputGroup>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="start" className="min-w-48">
                      {STATUS_OPTIONS.map((option) => (
                        <DropdownMenuItem selected={status === option}
                          key={option}
                          onClick={() => setStatus(option)}
                        >
                          {say(READINESS_ITEM_STATUS_LABELS[option])}
                        </DropdownMenuItem>
                      ))}
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>

                <InputGroup>
                  <InputGroupAddon align="block-start">
                    <InputGroupText>{say("Assigned to")}</InputGroupText>
                  </InputGroupAddon>
                  <InputGroupInput
                    value={assignedToName}
                    onChange={(event) => setAssignedToName(event.target.value)}
                    placeholder={td("unassignedOwns", { role: say(ROLE_LABELS[item.responsibleRole]) })}
                  />
                </InputGroup>

                <div className={UI_STACK.field}>
                  <DatePicker
                    label={say("Due Date")}
                    onChange={(e) => setDueAt(e)}
                    value={dueAt}
                    placeholder={say("Set Due Date")}
                  />
                  <span className={UI_TEXT.caption}>
                    {item.dueLabel}{say(". Clearing this makes the requirement open-ended.")}
                  </span>
                </div>

                <InputGroup>
                  <InputGroupAddon align="block-start">
                    <InputGroupText>{say("Evidence URL")}</InputGroupText>
                  </InputGroupAddon>
                  <InputGroupInput
                    value={evidenceUrl}
                    onChange={(event) => setEvidenceUrl(event.target.value)}
                    placeholder="https://drive.example.com/confirmation.pdf"
                  />
                </InputGroup>

                <InputGroup className="overflow-hidden">
                  <InputGroupAddon align="block-start">
                    <InputGroupText>{say("Notes")}</InputGroupText>
                  </InputGroupAddon>
                  <InputGroupTextarea
                    value={notes}
                    onChange={(event) => setNotes(event.target.value)}
                    placeholder={say("Add context for whoever picks this up next…")}
                    rows={4}
                    className="max-h-32 overflow-y-auto"
                  />
                </InputGroup>

                {error && (
                  <div className={UI_FEEDBACK.errorBanner}>
                    <TriangleAlert className={UI_ICON.lead} />
                    <span>{error}</span>
                  </div>
                )}
              </div>
            ) : (
              <div className={UI_STACK.sm}>
                <span className={UI_TEXT.label}>
                  {say("Notes")}
                </span>
                <p className={UI_TEXT.bodyMuted}>
                  {item.notes || say("No notes recorded.")}
                </p>
              </div>
            )}

            <Separator className="my-4" />

            <div className={UI_STACK.sm}>
              <span className={UI_TEXT.label}>
                {say("Activity history")}
              </span>
              <div className="flex items-start gap-2.5">
                <CalendarClock className="size-3.5 text-muted-foreground mt-0.5 shrink-0" />
                <p className={UI_TEXT.meta}>
                  {item.sourceTemplateRequirementId
                    ? say("Copied from the package when this group was created.")
                    : say("Added manually to this group.")}
                  {item.completedAt &&
                    td("markedComplete", { date: formatDate(item.completedAt, locale) })}
                </p>
              </div>
            </div>
          </div>
        )}

        {item && canEdit && (
          <SheetFooter className="border-t border-border/40 gap-2">
            <div className={UI_GRID.pair}>
              <Button
                variant="outline"
                size="sm"
                disabled={isPending}
                onClick={markNotRequired}
              >
                <MinusCircle />{" "}{say("Not Required")}
              </Button>
              <Button
                variant="destructive"
                size="sm"
                disabled={isPending || item.status === "BLOCKED"}
                onClick={() =>
                  submit({ status: "BLOCKED" }, "Requirement marked blocked")
                }
              >
                <Ban />{" "}{say("Mark Blocked")}
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={isPending || item.status === "COMPLETE"}
                onClick={() =>
                  submit({ status: "COMPLETE" }, "Requirement completed")
                }
              >
                <CheckCircle2 />{" "}{say("Mark Complete")}
              </Button>
              <Button size="sm" disabled={isPending} onClick={() => submit()}>
                {isPending && <Loader2 className="animate-spin" />}
                {say("Save Changes")}
              </Button>
            </div>
          </SheetFooter>
        )}
      </SheetContent>
    </Sheet>
  );
};

export default ReadinessItemDrawer;
