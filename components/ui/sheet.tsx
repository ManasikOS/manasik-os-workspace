"use client";

import * as React from "react";
import { Dialog as SheetPrimitive } from "@base-ui/react/dialog";

import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  useDismissGuard,
  type DismissGuardProps,
} from "@/components/ui/dismiss-guard";
import { DiscardPrompt } from "@/components/ui/dialog";
import { useEnterTransition } from "@/components/ui/use-enter-transition";
import { XIcon } from "lucide-react";

const SheetInputContext = React.createContext<
  ((event: React.FormEvent) => void) | undefined
>(undefined);

function Sheet({
  open,
  onOpenChange,
  busy,
  guardTyping,
  children,
  ...props
}: Omit<SheetPrimitive.Root.Props, "children"> &
  DismissGuardProps & { children?: React.ReactNode }) {
  const shownOpen = useEnterTransition(open);
  const guard = useDismissGuard({ open, busy, guardTyping, onOpenChange });
  const actions = React.useRef<SheetPrimitive.Root.Actions>(null);
  return (
    <SheetPrimitive.Root
      data-slot="sheet"
      {...props}
      actionsRef={actions}
      open={shownOpen}
      onOpenChange={guard.handleOpenChange}
    >
      <SheetInputContext.Provider value={guard.onInput}>
        {children}
      </SheetInputContext.Provider>
      <DiscardPrompt
        open={guard.asking}
        onKeep={guard.keep}
        onDiscard={() => {
          guard.discard();
          if (open === undefined) actions.current?.close();
        }}
      />
    </SheetPrimitive.Root>
  );
}

function SheetTrigger({ ...props }: SheetPrimitive.Trigger.Props) {
  return <SheetPrimitive.Trigger data-slot="sheet-trigger" {...props} />;
}

function SheetClose({ ...props }: SheetPrimitive.Close.Props) {
  return <SheetPrimitive.Close data-slot="sheet-close" {...props} />;
}

function SheetPortal({ ...props }: SheetPrimitive.Portal.Props) {
  return <SheetPrimitive.Portal data-slot="sheet-portal" {...props} />;
}

function SheetOverlay({ className, ...props }: SheetPrimitive.Backdrop.Props) {
  return (
    <SheetPrimitive.Backdrop
      data-slot="sheet-overlay"
      className={cn(
        "fixed inset-0 z-50 bg-black/10 transition-opacity duration-150 data-ending-style:opacity-0 data-starting-style:opacity-0 supports-backdrop-filter:backdrop-blur-xs",
        className,
      )}
      {...props}
    />
  );
}

function SheetContent({
  className,
  children,
  side = "right",
  showCloseButton = true,
  ...props
}: SheetPrimitive.Popup.Props & {
  /** "right" is the end edge and "left" the start edge, so both mirror in RTL. */
  side?: "top" | "right" | "bottom" | "left";
  showCloseButton?: boolean;
}) {
  const onInput = React.useContext(SheetInputContext);
  return (
    <SheetPortal>
      <SheetOverlay />
      <SheetPrimitive.Popup
        data-slot="sheet-content"
        onInput={onInput}
        data-side={side}
        className={cn(
          "fixed z-50 flex flex-col gap-4 bg-card  backdrop-blur-lg bg-clip-padding text-sm text-popover-foreground shadow-lg transition duration-200 ease-in-out data-ending-style:opacity-0 data-starting-style:opacity-0 data-[side=bottom]:inset-x-0 data-[side=bottom]:bottom-0 data-[side=bottom]:h-auto data-[side=bottom]:border-t data-[side=bottom]:data-ending-style:translate-y-[2.5rem] data-[side=bottom]:data-starting-style:translate-y-[2.5rem] data-[side=left]:inset-y-0 data-[side=left]:start-0 data-[side=left]:h-full data-[side=left]:w-3/4 data-[side=left]:border-e data-[side=left]:data-ending-style:translate-x-[-2.5rem] data-[side=left]:data-starting-style:translate-x-[-2.5rem] rtl:data-[side=left]:data-ending-style:translate-x-[2.5rem] rtl:data-[side=left]:data-starting-style:translate-x-[2.5rem] data-[side=right]:inset-y-0 data-[side=right]:end-0 data-[side=right]:h-full data-[side=right]:w-3/4 data-[side=right]:border-s data-[side=right]:data-ending-style:translate-x-[2.5rem] data-[side=right]:data-starting-style:translate-x-[2.5rem] rtl:data-[side=right]:data-ending-style:translate-x-[-2.5rem] rtl:data-[side=right]:data-starting-style:translate-x-[-2.5rem] data-[side=top]:inset-x-0 data-[side=top]:top-0 data-[side=top]:h-auto data-[side=top]:border-b data-[side=top]:data-ending-style:translate-y-[-2.5rem] data-[side=top]:data-starting-style:translate-y-[-2.5rem] sm:max-w-sm",
          // The default sm:max-w-sm has no side variant, so a caller's sm:max-w-* can replace it.
          className,
          // A phone has no room beside a sheet. Last, and important, so no caller's width wins there.
          "max-sm:w-full! max-sm:max-w-none! max-sm:min-w-0!",
        )}
        {...props}
      >
        {children}
        {showCloseButton && (
          <SheetPrimitive.Close
            data-slot="sheet-close"
            render={
              <Button
                variant="ghost"
                className="absolute top-3 end-3"
                size="icon-sm"
              />
            }
          >
            <XIcon />
            <span className="sr-only">Close</span>
          </SheetPrimitive.Close>
        )}
      </SheetPrimitive.Popup>
    </SheetPortal>
  );
}

function SheetHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="sheet-header"
      className={cn(
        "flex flex-col gap-0 bg-card! border-b border-muted-foreground/7 p-4",
        className,
      )}
      {...props}
    />
  );
}

function SheetFooter({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="sheet-footer"
      className={cn(
        "mt-auto flex bg-card border-t border-border/40 flex-row justify-end items-center  gap-2 p-4",
        className,
      )}
      {...props}
    />
  );
}

function SheetTitle({ className, ...props }: SheetPrimitive.Title.Props) {
  return (
    <SheetPrimitive.Title
      data-slot="sheet-title"
      className={cn(
        "font-heading text-xl tracking-tight font-semibold text-foreground",
        className,
      )}
      {...props}
    />
  );
}

function SheetDescription({
  className,
  ...props
}: SheetPrimitive.Description.Props) {
  return (
    <SheetPrimitive.Description
      data-slot="sheet-description"
      className={cn("text-sm text-muted-foreground", className)}
      {...props}
    />
  );
}

export {
  Sheet,
  SheetTrigger,
  SheetClose,
  SheetContent,
  SheetHeader,
  SheetFooter,
  SheetTitle,
  SheetDescription,
};
