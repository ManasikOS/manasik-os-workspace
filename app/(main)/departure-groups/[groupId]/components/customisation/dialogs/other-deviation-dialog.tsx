"use client";

import { useDataLabel } from "@/lib/i18n/use-data-label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { useResetOnOpen } from "@/hooks/use-reset-on-open";
import React, { useState } from "react";

import type { DepartureGroupManifestRow } from "../../../../types";
import {
  DeviationCommonFields,
  DeviationFormFooter,
  deviationConsequence,
  deviationFieldsCls,
  useDeviationCommonFields,
  useDeviationSubmit,
} from "./common";
import { UI_DIALOG } from "@/design-tokens";

interface OtherDeviationDialogProps {
  row: DepartureGroupManifestRow | null;
  departureGroupId: string;
  open: boolean;
  onClose: () => void;
  /** Render only the fields + footer, without an own Dialog wrapper, for use inside a master dialog. */
  embedded?: boolean;
}

const OtherDeviationDialog = ({
  row,
  departureGroupId,
  open,
  onClose,
  embedded = false,
}: OtherDeviationDialogProps) => {
  const say = useDataLabel();
  const [note, setNote] = useState("");

  const common = useDeviationCommonFields({ blocksDeparture: false });

  useResetOnOpen(open, row?.id ?? "", () => {
    setNote("");
    common.reset();
  });

  const detail = note.trim()
    ? { kind: "OTHER" as const, note: note.trim() }
    : null;
  const autoSummary = detail ? detail.note : "";

  const { submit, isPending } = useDeviationSubmit({
    pilgrim: row,
    departureGroupId,
    deviationType: "OTHER",
    onClose,
  });

  if (!row) return null;

  const body = (
    <>
      <div className={deviationFieldsCls}>
        <Textarea
          rows={3}
          placeholder={say("Describe the deviation")}
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />

        <DeviationCommonFields common={common} autoSummary={autoSummary} />
      </div>

      <DeviationFormFooter
        embedded={embedded}
        onClose={onClose}
        onSubmit={() => submit(detail, common, autoSummary)}
        disabled={!detail || isPending}
        isPending={isPending}
        consequence={deviationConsequence(row, common, autoSummary)}
      />
    </>
  );

  if (embedded) return body;

  return (
    <Dialog open={open} busy={isPending} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className={UI_DIALOG.scrolling}>
        <DialogHeader className="shrink-0">
          <DialogTitle>{say("Other Customisation")}</DialogTitle>
          <DialogDescription>{row.fullName}</DialogDescription>
        </DialogHeader>
        {body}
      </DialogContent>
    </Dialog>
  );
};

export default OtherDeviationDialog;
