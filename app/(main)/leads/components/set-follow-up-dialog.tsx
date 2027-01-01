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
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { AlertCircle, CalendarClock } from "lucide-react";
import React, { useState } from "react";

import type { FollowUpType, LeadListItem } from "../types";
import { useLeads } from "../leads-store";
import { FOLLOW_UP_TYPE_LABELS, defaultFollowUpInput, isoToLocalInput, localInputToIso } from "../utils";
import { UI_DIALOG, UI_ICON, UI_ROW, UI_STACK, UI_TEXT } from "@/design-tokens";

interface SetFollowUpDialogProps {
  lead: LeadListItem | null;
  onClose: () => void;
  onSubmit: (input: {
    nextFollowUpAt: string;
    followUpType: FollowUpType;
    followUpOwnerId: string;
  }) => void;
}

/** Schedules or reschedules the next follow-up on its own, without logging a contact. */
const SetFollowUpDialog = ({ lead, onClose, onSubmit }: SetFollowUpDialogProps) => {
  if (!lead) return null;
  return <SetFollowUpForm key={lead.id} lead={lead} onClose={onClose} onSubmit={onSubmit} />;
};

function SetFollowUpForm({
  lead,
  onClose,
  onSubmit,
}: {
  lead: LeadListItem;
  onClose: () => void;
  onSubmit: SetFollowUpDialogProps["onSubmit"];
}) {
  const { staffOptions } = useLeads();
  const t = useTranslations("leads.followUp");
  const label = useDataLabel();
  const [followUpAt, setFollowUpAt] = useState(() =>
    lead.nextFollowUpAt ? isoToLocalInput(lead.nextFollowUpAt) : defaultFollowUpInput(lead.source),
  );
  const [followUpType, setFollowUpType] = useState<FollowUpType>(lead.followUpType ?? "CALL");
  const [ownerId, setOwnerId] = useState(lead.assignedToId);
  const [error, setError] = useState<string | null>(null);

  const submit = () => {
    const iso = localInputToIso(followUpAt);
    if (!iso) {
      setError(t("invalidDate"));
      return;
    }
    if (Date.parse(iso) < Date.now()) {
      setError(t("past"));
      return;
    }
    onSubmit({ nextFollowUpAt: iso, followUpType, followUpOwnerId: ownerId });
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className={UI_DIALOG.md}>
        <DialogHeader>
          <DialogTitle className={UI_ROW.default}>
            <CalendarClock className={`${UI_ICON.md} text-primary`} /> {t("title")}
          </DialogTitle>
          <DialogDescription>
            {lead.name} · {lead.reference}
          </DialogDescription>
        </DialogHeader>

        <div className={UI_STACK.md}>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className={UI_STACK.xs}>
              <label htmlFor="set-followup-when" className={UI_TEXT.label}>
                {t("when")}
              </label>
              <InputGroup>
                <InputGroupAddon align="inline-start" className="ps-2.5">
                  <CalendarClock className={UI_ICON.smMuted} />
                </InputGroupAddon>
                <InputGroupInput
                  id="set-followup-when"
                  type="datetime-local"
                  value={followUpAt}
                  onChange={(event) => setFollowUpAt(event.target.value)}
                />
              </InputGroup>
            </div>

            <div className={UI_STACK.xs}>
              <label htmlFor="set-followup-type" className={UI_TEXT.label}>
                {t("type")}
              </label>
              <Select
                value={followUpType}
                onValueChange={(value) => setFollowUpType(value as FollowUpType)}
              >
                <SelectTrigger id="set-followup-type" className="w-full">
                  <SelectValue>{() => label(FOLLOW_UP_TYPE_LABELS[followUpType])}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {(Object.entries(FOLLOW_UP_TYPE_LABELS) as [FollowUpType, string][]).map(
                    ([value, name]) => (
                      <SelectItem key={value} value={value}>
                        {label(name)}
                      </SelectItem>
                    ),
                  )}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className={UI_STACK.xs}>
            <label htmlFor="set-followup-owner" className={UI_TEXT.label}>
              {t("owner")}
            </label>
            <Select value={ownerId} onValueChange={(value) => setOwnerId(value ?? "")}>
              <SelectTrigger id="set-followup-owner" className="w-full">
                <SelectValue>{() => staffOptions.find((staff) => staff.id === ownerId)?.name ?? t("selectOwner")}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                {staffOptions.map((staff) => (
                  <SelectItem key={staff.id} value={staff.id}>
                    {staff.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {error && (
            <p role="alert" className={`${UI_ROW.tight} ${UI_TEXT.errorCaption} font-medium`}>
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

export default SetFollowUpDialog;
