"use client";

import { AlertTriangle } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  useUnsavedChangesGuard,
  type BlockedNavigation,
} from "@/hooks/use-unsaved-changes-guard";

/**
 * One way out of a form with unsaved edits, however it is dismissed: Escape, a
 * click outside, Close, Cancel, Back or a link. Route every dismissal through
 * `attempt`, and render `prompt` inside the form's own dialog so it stacks.
 */
export function useDiscardGuard({
  isDirty,
  onDiscard,
}: {
  isDirty: boolean;
  onDiscard: () => void;
}) {
  // What to do if they choose to discard; null while nothing is being asked.
  const [then, setThen] = useState<(() => void) | null>(null);
  const guard = useUnsavedChangesGuard({
    isDirty,
    onBlocked: (navigation: BlockedNavigation) =>
      setThen(() => () => {
        onDiscard();
        guard.leave(navigation);
      }),
  });

  const attempt = (action: () => void = onDiscard) => {
    if (isDirty) setThen(() => action);
    else action();
  };

  const prompt = (
    <Dialog open={then !== null} onOpenChange={(next) => !next && setThen(null)}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <AlertTriangle className="size-5 text-destructive" aria-hidden />
            Discard unsaved changes?
          </DialogTitle>
          <DialogDescription>
            What you entered has not been saved and will be lost.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline_without_border" onClick={() => setThen(null)}>
            Keep editing
          </Button>
          <Button
            variant="destructive"
            onClick={() => {
              setThen(null);
              then?.();
            }}
          >
            Discard changes
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );

  return { attempt, prompt };
}
