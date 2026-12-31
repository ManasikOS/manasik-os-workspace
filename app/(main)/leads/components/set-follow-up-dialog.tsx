"use client";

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
  const [followUpAt, setFollowUpAt] = useState(() =>
    lead.nextFollowUpAt ? isoToLocalInput(lead.nextFollowUpAt) : defaultFollowUpInput(lead.source),
  );
  const [followUpType, setFollowUpType] = useState<FollowUpType>(lead.followUpType ?? "CALL");
  const [ownerId, setOwnerId] = useState(lead.assignedToId);
  const [error, setError] = useState<string | null>(null);

  const submit = () => {
    const iso = localInputToIso(followUpAt);
    if (!iso) {
      setError("Enter a valid date and time.");
      return;
    }
    if (Date.parse(iso) < Date.now()) {
      setError("The next follow-up cannot be in the past.");
      return;
    }
    onSubmit({ nextFollowUpAt: iso, followUpType, followUpOwnerId: ownerId });
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className={UI_DIALOG.md}>
        <DialogHeader>
          <DialogTitle className={UI_ROW.default}>
            <CalendarClock className={`${UI_ICON.md} text-primary`} /> Set follow-up
          </DialogTitle>
          <DialogDescription>
            {lead.name} · {lead.reference}
          </DialogDescription>
        </DialogHeader>

        <div className={UI_STACK.md}>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className={UI_STACK.xs}>
              <label htmlFor="set-followup-when" className={UI_TEXT.label}>
                When
              </label>
              <InputGroup>
                <InputGroupAddon align="inline-start" className="pl-2.5">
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
                Type
              </label>
              <Select
                value={followUpType}
                onValueChange={(value) => setFollowUpType(value as FollowUpType)}
              >
                <SelectTrigger id="set-followup-type" className="w-full">
                  <SelectValue>{() => FOLLOW_UP_TYPE_LABELS[followUpType]}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {(Object.entries(FOLLOW_UP_TYPE_LABELS) as [FollowUpType, string][]).map(
                    ([value, label]) => (
                      <SelectItem key={value} value={value}>
                        {label}
                      </SelectItem>
                    ),
                  )}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className={UI_STACK.xs}>
            <label htmlFor="set-followup-owner" className={UI_TEXT.label}>
              Follow-up owner
            </label>
            <Select value={ownerId} onValueChange={(value) => setOwnerId(value ?? "")}>
              <SelectTrigger id="set-followup-owner" className="w-full">
                <SelectValue>{() => staffOptions.find((staff) => staff.id === ownerId)?.name ?? "Select an owner"}</SelectValue>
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
            Cancel
          </Button>
          <Button onClick={submit}>
            Save follow-up
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default SetFollowUpDialog;
