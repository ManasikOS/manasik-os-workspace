"use client";

import { useTranslations } from "next-intl";
import { useDataLabel } from "@/lib/i18n/use-data-label";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { InputGroup, InputGroupTextarea } from "@/components/ui/input-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { AlertCircle, Ban } from "lucide-react";
import React, { useState } from "react";

import type { LeadListItem, LeadLostReason } from "../types";
import { LOST_REASON_LABELS } from "../utils";
import { UI_DIALOG, UI_ICON, UI_ROW, UI_STACK, UI_TEXT } from "@/design-tokens";

interface MarkLostDialogProps {
  /** One lead, or a bulk selection. `null` closes the dialog. */
  leads: LeadListItem[] | null;
  onClose: () => void;
  onConfirm: (
    leads: LeadListItem[],
    reason: LeadLostReason,
    note: string,
  ) => void;
}

/**
 * Marking a lead lost is the one stage change that cannot be undone by simply
 * picking another chip — it clears the follow-up and drops the lead out of the
 * working pipeline — so it asks for a reason first. Without one there is no way
 * to tell later whether the agency is losing on price or on response time.
 */
const MarkLostDialog = ({ leads, onClose, onConfirm }: MarkLostDialogProps) => {
  if (!leads || leads.length === 0) return null;
  // Keyed on the selection, so reopening for a different lead starts blank
  // through a remount rather than a reset effect.
  return (
    <MarkLostForm
      key={leads.map((lead) => lead.id).join("|")}
      leads={leads}
      onClose={onClose}
      onConfirm={onConfirm}
    />
  );
};

function MarkLostForm({
  leads,
  onClose,
  onConfirm,
}: {
  leads: LeadListItem[];
  onClose: () => void;
  onConfirm: (
    leads: LeadListItem[],
    reason: LeadLostReason,
    note: string,
  ) => void;
}) {
  const t = useTranslations("leads.lost");
  const label = useDataLabel();
  const [reason, setReason] = useState<LeadLostReason | "">("");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);

  const single = leads.length === 1 ? leads[0] : null;

  const confirm = () => {
    if (!reason) {
      setError(t("needReason"));
      return;
    }
    onConfirm(leads, reason, note);
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className={UI_DIALOG.md}>
        <DialogHeader>
          <DialogTitle className={`${UI_ROW.default} text-destructive`}>
            <Ban className="size-5" />
            {single ? t("one") : t("many", { count: leads.length })}
          </DialogTitle>
          <DialogDescription>
            {single
              ? t("oneDesc", { name: single.name, reference: single.reference })
              : t("manyDesc")}
          </DialogDescription>
        </DialogHeader>

        <div className={UI_STACK.md}>
          <div className={UI_STACK.xs}>
            <label
              htmlFor="mark-lost-reason"
              className={UI_TEXT.label}
            >
              {t("reason")} <span className="text-destructive">*</span>
            </label>
            <Select
              value={reason}
              onValueChange={(value) => {
                setReason(value as LeadLostReason);
                setError(null);
              }}
            >
              <SelectTrigger id="mark-lost-reason" className="w-full">
                <SelectValue>{() => (reason ? label(LOST_REASON_LABELS[reason]) : t("select"))}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="">
                  {t("select")}
                </SelectItem>
                {(
                  Object.entries(LOST_REASON_LABELS) as [LeadLostReason, string][]
                ).map(([value, name]) => (
                  <SelectItem key={value} value={value}>
                    {label(name)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className={UI_STACK.xs}>
            <label
              htmlFor="mark-lost-note"
              className={UI_TEXT.label}
            >
              {t("note")}
            </label>
            <InputGroup className="h-20">
              <InputGroupTextarea
                id="mark-lost-note"
                rows={3}
                value={note}
                onChange={(event) => setNote(event.target.value)}
                placeholder={t("placeholder")}
                className="p-2.5"
              />
            </InputGroup>
          </div>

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
            {t("keep")}
          </Button>
          <Button
            variant="destructive"
            onClick={confirm}
          >
            {t("confirm")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default MarkLostDialog;
