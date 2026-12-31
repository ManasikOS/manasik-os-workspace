"use client";

import { Loader2 } from "lucide-react";
import React, { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { UI_DIALOG } from "@/design-tokens";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { toast } from "@/components/ui/toast";
import { useResetOnOpen } from "@/hooks/use-reset-on-open";

import { bulkUpdateOperationsTasksAction } from "../actions";

interface ReassignTaskDialogProps {
  taskRefs: { id: string; departureGroupId: string }[];
  itemsLabel: string;
  currentOwnerName?: string | null;
  open: boolean;
  onClose: () => void;
  /** Called after a successful save, not on cancel. */
  onSaved?: () => void;
}

const ReassignTaskDialog = ({ taskRefs, itemsLabel, currentOwnerName, open, onClose, onSaved }: ReassignTaskDialogProps) => {
  const [isPending, startTransition] = useTransition();
  const [name, setName] = useState("");

  useResetOnOpen(open, taskRefs.map((r) => r.id).join(","), () => setName(currentOwnerName ?? ""));

  const submit = (ownerName: string) => {
    startTransition(async () => {
      const result = await bulkUpdateOperationsTasksAction({ taskIds: taskRefs, ownerName });
      if (!result.ok) {
        toast.add({ title: "Could not reassign", description: result.error });
        return;
      }
      toast.add({ title: ownerName ? `Assigned to ${ownerName}` : "Unassigned" });
      onSaved?.();
      onClose();
    });
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className={UI_DIALOG.md}>
        <DialogHeader>
          <DialogTitle>Reassign task{taskRefs.length > 1 ? "s" : ""}</DialogTitle>
          <DialogDescription>{itemsLabel}</DialogDescription>
        </DialogHeader>
        <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Owner name" aria-label="Owner name" />
        <DialogFooter>
          {(taskRefs.length > 1 || currentOwnerName) && (
            <Button variant="ghost" className="mr-auto text-destructive" disabled={isPending} onClick={() => submit("")}>
              Unassign{taskRefs.length > 1 ? ` ${taskRefs.length} tasks` : ""}
            </Button>
          )}
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => submit(name.trim())} disabled={isPending || !name.trim()}>
            {isPending && <Loader2 className="animate-spin" />} Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default ReassignTaskDialog;
