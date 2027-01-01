"use client";

import { useTranslations } from "next-intl";
import { useDataLabel } from "@/lib/i18n/use-data-label";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupTextarea,
} from "@/components/ui/input-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { AlertCircle, Calendar, MessageSquare } from "lucide-react";
import React, { useState } from "react";

import type { FollowUpType, LeadListItem, LeadStage } from "../types";
import {
  ACTIVE_STAGE_ORDER,
  FOLLOW_UP_TYPE_LABELS,
  STAGE_LABELS,
  defaultFollowUpInput,
  isoToLocalInput,
  localInputToIso,
  nextStage,
} from "../utils";
import { UI_DIALOG, UI_ICON, UI_ROW, UI_STACK, UI_TEXT } from "@/design-tokens";

export interface LogContactSubmission {
  summary: string;
  nextFollowUpAt: string | null;
  followUpType: FollowUpType;
  advanceToStage: LeadStage;
}

interface LogContactDialogProps {
  lead: LeadListItem | null;
  onClose: () => void;
  onSubmit: (lead: LeadListItem, submission: LogContactSubmission) => void;
}

/**
 * Records what was said and re-arms the follow-up in the same step.
 *
 * Leaving a lead with no next action is the main way a pipeline rots, so the
 * dialog schedules one by default and makes clearing it a deliberate choice.
 */
const LogContactDialog = ({ lead, onClose, onSubmit }: LogContactDialogProps) => {
  if (!lead) return null;
  // Keyed on the lead, so opening a different one remounts the form rather than
  // resetting it from an effect — no cascading render, and no chance of the
  // previous lead's half-typed note surviving.
  return <LogContactForm key={lead.id} lead={lead} onClose={onClose} onSubmit={onSubmit} />;
};

function LogContactForm({
  lead,
  onClose,
  onSubmit,
}: {
  lead: LeadListItem;
  onClose: () => void;
  onSubmit: (lead: LeadListItem, submission: LogContactSubmission) => void;
}) {
  const t = useTranslations("leads.log");
  const label = useDataLabel();
  const [summary, setSummary] = useState("");
  const [scheduleNext, setScheduleNext] = useState(true);
  const [followUpAt, setFollowUpAt] = useState(() =>
    // Keep an existing future slot; otherwise propose the source's default.
    lead.nextFollowUpAt && (lead.daysUntilFollowUp ?? -1) >= 0
      ? isoToLocalInput(lead.nextFollowUpAt)
      : defaultFollowUpInput(lead.source),
  );
  const [followUpType, setFollowUpType] = useState<FollowUpType>(
    lead.followUpType ?? "CALL",
  );
  const [stage, setStage] = useState<LeadStage>(
    () => nextStage(lead.stage) ?? lead.stage,
  );
  const [error, setError] = useState<string | null>(null);

  const submit = () => {
    if (!summary.trim()) {
      setError(t("needNote"));
      return;
    }

    const iso = scheduleNext ? localInputToIso(followUpAt) : null;
    if (scheduleNext && !iso) {
      setError(t("invalidDate"));
      return;
    }
    if (iso && Date.parse(iso) < Date.now()) {
      setError(t("past"));
      return;
    }

    onSubmit(lead, {
      summary,
      nextFollowUpAt: iso,
      followUpType,
      advanceToStage: stage,
    });
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className={UI_DIALOG.lg}>
        <DialogHeader>
          <DialogTitle className={UI_ROW.default}>
            <MessageSquare className={`${UI_ICON.md} text-primary`} /> {t("title")}
          </DialogTitle>
          <DialogDescription>
            {lead.name} · {lead.reference}
          </DialogDescription>
        </DialogHeader>

        <div className={UI_STACK.md}>
          <div className={UI_STACK.xs}>
            <label
              htmlFor="log-contact-summary"
              className={UI_TEXT.label}
            >
              {t("happened")} <span className="text-destructive">*</span>
            </label>
            <InputGroup className="h-24">
              <InputGroupTextarea
                id="log-contact-summary"
                rows={3}
                value={summary}
                onChange={(event) => setSummary(event.target.value)}
                placeholder={t("placeholder")}
                className="p-2.5"
              />
            </InputGroup>
          </div>

          <div className={UI_STACK.xs}>
            <label
              htmlFor="log-contact-stage"
              className={UI_TEXT.label}
            >
              {t("stage")}
            </label>
            <Select
              value={stage}
              onValueChange={(value) => setStage(value as LeadStage)}
            >
              <SelectTrigger id="log-contact-stage" className="w-full">
                <SelectValue>{() => label(STAGE_LABELS[stage])}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                {ACTIVE_STAGE_ORDER.map((entry) => (
                  <SelectItem key={entry} value={entry}>
                    {entry === lead.stage ? t("noChange", { stage: label(STAGE_LABELS[entry]) }) : label(STAGE_LABELS[entry])}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <label className={`${UI_TEXT.label} ${UI_ROW.default} cursor-pointer select-none`}>
            <Checkbox
              checked={scheduleNext}
              onCheckedChange={(checked) => setScheduleNext(checked === true)}
            />
            {t("schedule")}
          </label>

          {scheduleNext && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className={UI_STACK.xs}>
                <label
                  htmlFor="log-contact-when"
                  className={UI_TEXT.label}
                >
                  {t("when")}
                </label>
                <InputGroup>
                  <InputGroupAddon align="inline-start" className="ps-2.5">
                    <Calendar className={UI_ICON.smMuted} />
                  </InputGroupAddon>
                  <InputGroupInput
                    id="log-contact-when"
                    type="datetime-local"
                    value={followUpAt}
                    onChange={(event) => setFollowUpAt(event.target.value)}
                  />
                </InputGroup>
              </div>

              <div className={UI_STACK.xs}>
                <label
                  htmlFor="log-contact-type"
                  className={UI_TEXT.label}
                >
                  {t("type")}
                </label>
                <Select
                  value={followUpType}
                  onValueChange={(value) =>
                    setFollowUpType(value as FollowUpType)
                  }
                >
                  <SelectTrigger id="log-contact-type" className="w-full">
                    <SelectValue>{() => label(FOLLOW_UP_TYPE_LABELS[followUpType])}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {(
                      Object.entries(FOLLOW_UP_TYPE_LABELS) as [
                        FollowUpType,
                        string,
                      ][]
                    ).map(([value, name]) => (
                      <SelectItem key={value} value={value}>
                        {label(name)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          )}

          {!scheduleNext && (
            <p className={`${UI_ROW.tight} ${UI_TEXT.caption}`}>
              <AlertCircle className={UI_ICON.xs} />
              {t("willShow")}
            </p>
          )}

          {error && (
            <p
              role="alert"
              className={`${UI_ROW.tight} ${UI_TEXT.errorCaption} font-medium`}
            >
              <AlertCircle className={UI_ICON.xs} />
              {error}
            </p>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {t("cancel")}
          </Button>
          <Button onClick={submit}>
            {t("save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default LogContactDialog;
