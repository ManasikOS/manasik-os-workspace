"use client";

import { Loader2 } from "lucide-react";
import React, { useMemo, useState, useTransition } from "react";

import { DateTimePicker, toLocalInputValue } from "@/components/shared/date-time-picker";
import { Field, SelectMenu } from "@/components/shared/form-field";
import SectionHeading from "@/components/shared/section-heading";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { InputGroupInput, InputGroupTextarea } from "@/components/ui/input-group";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { toast } from "@/components/ui/toast";
import { UI_DIALOG, UI_GRID, UI_PANEL, UI_STACK, UI_TEXT } from "@/design-tokens";
import { useResetOnOpen } from "@/hooks/use-reset-on-open";

import { VISA_TYPE_CATALOGUE, batchDeadlineDefault, defaultVisaTypeFor } from "@/lib/data/visa/visa-copy";

import { createBatchAction } from "../actions";
import type { VisaListItem } from "../types";

interface CreateBatchSheetProps {
  applications: VisaListItem[];
  currentStaffName: string | null;
  open: boolean;
  onClose: () => void;
  preselectedGroupId?: string | null;
}

/** The spec's most important Visa-only capability. Ineligible pilgrims stay
 *  visible, disabled, with their blocker — hiding them just moves the "why
 *  isn't he in the batch?" question to a phone call. */
const CreateBatchSheet = ({ applications, currentStaffName, open, onClose, preselectedGroupId }: CreateBatchSheetProps) => {
  const [isPending, startTransition] = useTransition();

  const [groupId, setGroupId] = useState("");
  const [visaType, setVisaType] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [ownerName, setOwnerName] = useState("");
  const [batchReference, setBatchReference] = useState("");
  const [deadline, setDeadline] = useState("");
  const [notes, setNotes] = useState("");

  const groupOptions = useMemo(
    () => [...new Map(applications.map((a) => [a.groupId, { groupName: a.groupName, groupCode: a.groupCode, journeyType: a.journeyType }])).entries()],
    [applications],
  );

  useResetOnOpen(open, preselectedGroupId ?? "new", () => {
    const initialGroup = preselectedGroupId ?? groupOptions[0]?.[0] ?? "";
    setGroupId(initialGroup);
    const group = groupOptions.find(([id]) => id === initialGroup)?.[1];
    const defaultType = group ? defaultVisaTypeFor(group.journeyType as keyof typeof VISA_TYPE_CATALOGUE) : "";
    setVisaType(defaultType);
    setSelected(new Set());
    setOwnerName(currentStaffName ?? "");
    setBatchReference("");
    setDeadline(toLocalInputValue(batchDeadlineDefault()));
    setNotes("");
  });

  const groupApplications = useMemo(() => applications.filter((a) => a.groupId === groupId), [applications, groupId]);
  const eligible = groupApplications.filter((a) => a.visaStatus === "READY_TO_SUBMIT" || a.visaStatus === "REWORK_REQUIRED");

  const toggle = (journeyId: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(journeyId)) next.delete(journeyId);
      else next.add(journeyId);
      return next;
    });
  };

  const submit = () => {
    if (!groupId || !visaType.trim() || selected.size === 0 || !ownerName.trim() || !batchReference.trim()) return;
    startTransition(async () => {
      const result = await createBatchAction({
        departureGroupId: groupId,
        visaType: visaType.trim(),
        journeyIds: [...selected],
        ownerId: null,
        ownerName: ownerName.trim(),
        batchReference: batchReference.trim(),
        submissionDeadline: deadline ? new Date(deadline).toISOString() : null,
        notes: notes.trim() || null,
      });
      if (!result.ok) {
        toast.add({ title: "Could not create batch", description: result.error });
        return;
      }
      toast.add({ title: `Batch created — ${selected.size} application(s)` });
      onClose();
    });
  };

  return (
    <Sheet open={open} onOpenChange={(next) => !next && onClose()}>
      <SheetContent side="right" className="data-[side=right]:sm:max-w-lg w-full p-0 gap-0">
        <SheetHeader>
          <SheetTitle className="pr-8 text-xl">Create Visa Batch</SheetTitle>
          <SheetDescription className="mt-1">
            Group applications ready to submit, with a named owner and deadline.
          </SheetDescription>
        </SheetHeader>

        <div className={`${UI_DIALOG.scrollBody} ${UI_STACK.card} p-4`}>
          <div className={UI_GRID.form}>
            <Field label="Departure Group" required>
              <SelectMenu
                label="Departure Group"
                value={groupId}
                options={groupOptions.map(([id, g]) => ({ value: id, label: `${g.groupName} (${g.groupCode})` }))}
                onChange={(value) => {
                  setGroupId(value);
                  setSelected(new Set());
                  const group = groupOptions.find(([id]) => id === value)?.[1];
                  if (group) setVisaType(defaultVisaTypeFor(group.journeyType as keyof typeof VISA_TYPE_CATALOGUE));
                }}
              />
            </Field>
            <Field label="Visa Type" required>
              <InputGroupInput
                aria-label="Visa Type"
                value={visaType}
                onChange={(e) => setVisaType(e.target.value)}
                placeholder="Umrah Visa"
              />
            </Field>
          </div>

          <div className={UI_STACK.sm}>
            <SectionHeading
              title="Pilgrims"
              description={`${eligible.length} of ${groupApplications.length} ready to submit · ${selected.size} selected`}
            />
            {groupApplications.length > 0 && eligible.length === 0 && (
              <p className={UI_PANEL.note}>Verify the outstanding documents before creating a batch for this group.</p>
            )}
            {groupApplications.length === 0 ? (
              <p className={`${UI_TEXT.meta} py-4 text-center`}>No applications on this group.</p>
            ) : (
              <ul className="max-h-72 shrink-0 overflow-y-auto custom-scroll divide-y divide-border/40">
                {groupApplications.map((a) => {
                  const eligibleRow = a.visaStatus === "READY_TO_SUBMIT" || a.visaStatus === "REWORK_REQUIRED";
                  const blocker =
                    a.gatingOutstanding > 0
                      ? `${a.gatingOutstanding} document(s) outstanding`
                      : a.visaStatus === "APPROVED"
                        ? "Visa already issued"
                        : a.visaStatus === "SUBMITTED" || a.visaStatus === "UNDER_REVIEW"
                          ? "Already lodged"
                          : "Not ready";
                  return (
                    <li key={a.journeyId}>
                      <label
                        className={`flex items-center gap-2.5 px-1 py-2 ${eligibleRow ? "cursor-pointer hover:bg-muted/50" : ""}`}
                      >
                        <Checkbox
                          checked={selected.has(a.journeyId)}
                          disabled={!eligibleRow}
                          onCheckedChange={() => toggle(a.journeyId)}
                        />
                        <span className={`${eligibleRow ? UI_TEXT.body : UI_TEXT.bodyMuted} min-w-0 flex-1 truncate`}>
                          {a.fullName}
                        </span>
                        {!eligibleRow && <span className={UI_TEXT.numberMuted}>{blocker}</span>}
                      </label>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <div className={UI_GRID.form}>
            <Field label="Submission Owner" required>
              <InputGroupInput
                aria-label="Submission Owner"
                value={ownerName}
                onChange={(e) => setOwnerName(e.target.value)}
                placeholder="S. Rizna"
              />
            </Field>
            <Field label="Batch Reference" required>
              <InputGroupInput
                aria-label="Batch Reference"
                value={batchReference}
                onChange={(e) => setBatchReference(e.target.value)}
                placeholder="AUG-UMR-04-B02"
              />
            </Field>
          </div>

          <div className="shrink-0">
            <DateTimePicker label="Submission Deadline" value={deadline} onChange={setDeadline} />
          </div>

          <Field label="Notes" className="shrink-0">
            <InputGroupTextarea
              aria-label="Notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={2}
              placeholder="Optional"
            />
          </Field>
        </div>

        <SheetFooter>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={isPending || !groupId || selected.size === 0 || !ownerName.trim() || !batchReference.trim()}>
            {isPending && <Loader2 className="animate-spin" />} Create Batch
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
};

export default CreateBatchSheet;
