"use client";

import * as React from "react";
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";

export interface DismissGuardProps {
  /** A save is in flight: nothing closes until it settles. */
  busy?: boolean;
  /**
   * Ask before Escape or an outside click throws away typed text (on by
   * default). Turn off where the form runs its own `useDiscardGuard`.
   */
  guardTyping?: boolean;
}

/**
 * Stops Escape and outside clicks from silently losing typed input. Close and
 * Cancel are deliberate, so they are left alone.
 */
export function useDismissGuard({
  open,
  busy = false,
  guardTyping = true,
  onOpenChange,
}: DismissGuardProps & {
  open: boolean | undefined;
  onOpenChange: DialogPrimitive.Root.Props["onOpenChange"];
}) {
  const typed = React.useRef(false);
  const [asking, setAsking] =
    React.useState<DialogPrimitive.Root.ChangeEventDetails | null>(null);

  React.useEffect(() => {
    if (open === false) typed.current = false;
  }, [open]);

  return {
    /** Spread on the popup: `input` bubbles from every field inside it. */
    onInput: (event: React.FormEvent) => {
      const field = event.target as HTMLInputElement;
      // Searching a list is not work anyone minds losing.
      if (
        field.type !== "search" &&
        field.role !== "combobox" &&
        !field.hasAttribute("data-no-guard")
      ) {
        typed.current = true;
      }
    },
    handleOpenChange: (
      next: boolean,
      details: DialogPrimitive.Root.ChangeEventDetails,
    ) => {
      if (!next) {
        if (busy) return details.cancel();
        const accidental =
          details.reason === "escape-key" || details.reason === "outside-press";
        if (guardTyping && typed.current && accidental) {
          details.cancel();
          setAsking(details);
          return;
        }
        typed.current = false;
      }
      onOpenChange?.(next, details);
    },
    asking: asking !== null,
    keep: () => setAsking(null),
    discard: () => {
      typed.current = false;
      if (asking) onOpenChange?.(false, asking);
      setAsking(null);
    },
  };
}
