"use client";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { UI_STACK, UI_TEXT } from "@/design-tokens";

/** What an auto-assign run did: who got a room, who did not, and why. */
export default function RoomAssignmentOutcomeDialog({
  outcome,
  onClose,
}: {
  outcome: { hotel: string; assigned: string[]; skipped: { name: string; reason: string }[] } | null;
  onClose: () => void;
}) {
  return (
    <Dialog open={outcome !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Room assignment at {outcome?.hotel}</DialogTitle>
          <DialogDescription>
            {outcome?.assigned.length ?? 0} assigned, {outcome?.skipped.length ?? 0} skipped.
          </DialogDescription>
        </DialogHeader>
        <div className={`${UI_STACK.card} max-h-80 overflow-y-auto text-sm`}>
          {!!outcome?.skipped.length && (
            <div>
              <p className="font-medium text-foreground">Skipped</p>
              {outcome.skipped.map((entry, index) => (
                <p key={`${entry.name}-${index}`} className={UI_TEXT.meta}>
                  {entry.name}: {entry.reason}
                </p>
              ))}
            </div>
          )}
          {!!outcome?.assigned.length && (
            <div>
              <p className="font-medium text-foreground">Assigned</p>
              <p className={UI_TEXT.meta}>{outcome.assigned.join(", ")}</p>
            </div>
          )}
        </div>
        <DialogFooter>
          <Button onClick={onClose}>Close</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
