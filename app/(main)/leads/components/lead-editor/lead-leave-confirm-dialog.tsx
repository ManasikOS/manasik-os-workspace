"use client";

import { useDataLabel } from "@/lib/i18n/use-data-label";
import React from "react";
import { AlertTriangle } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { UI_DIALOG, UI_ROW } from "@/design-tokens";

interface LeadLeaveConfirmDialogProps {
  open: boolean;
  onKeepEditing: () => void;
  onConfirmDiscard: () => void;
}

export default function LeadLeaveConfirmDialog({
  open,
  onKeepEditing,
  onConfirmDiscard,
}: LeadLeaveConfirmDialogProps) {
  const say = useDataLabel();
  return (
    <Dialog open={open} onOpenChange={(val) => !val && onKeepEditing()}>
      <DialogContent className={UI_DIALOG.md}>
        <DialogHeader>
          <DialogTitle className={`${UI_ROW.default} text-destructive`}>
            <AlertTriangle className="size-5" />{" "}{say("Discard unsaved lead?")}
          </DialogTitle>
          <DialogDescription>
            {say("You have entered information for this new lead. If you close now, all unsaved details will be lost.")}
          </DialogDescription>
        </DialogHeader>

        <DialogFooter>
          <Button
            type="button"
            variant="outline_without_border"
            onClick={onKeepEditing}
          >
            {say("Keep Editing")}
          </Button>
          <Button
            type="button"
            variant="destructive"
            onClick={onConfirmDiscard}
          >
            {say("Discard Changes")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
