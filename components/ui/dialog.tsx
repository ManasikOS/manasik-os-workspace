"use client";

import * as React from "react";
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";

import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  useDismissGuard,
  type DismissGuardProps,
} from "@/components/ui/dismiss-guard";
import { useEnterTransition } from "@/components/ui/use-enter-transition";
import { XIcon } from "lucide-react";

const DialogInputContext = React.createContext<
  ((event: React.FormEvent) => void) | undefined
>(undefined);

function Dialog({
  open,
  onOpenChange,
  busy,
  guardTyping,
  children,
  ...props
}: Omit<DialogPrimitive.Root.Props, "children"> &
  DismissGuardProps & { children?: React.ReactNode }) {
  const shownOpen = useEnterTransition(open);
  const guard = useDismissGuard({ open, busy, guardTyping, onOpenChange });
  // Uncontrolled dialogs keep their own state, so a discard has to close them.
  const actions = React.useRef<DialogPrimitive.Root.Actions>(null);
  return (
    <DialogPrimitive.Root
      data-slot="dialog"
      {...props}
      actionsRef={actions}
      open={shownOpen}
      onOpenChange={guard.handleOpenChange}
    >
      <DialogInputContext.Provider value={guard.onInput}>
        {children}
      </DialogInputContext.Provider>
      <DiscardPrompt
        open={guard.asking}
        onKeep={guard.keep}
        onDiscard={() => {
          guard.discard();
          if (open === undefined) actions.current?.close();
        }}
      />
    </DialogPrimitive.Root>
  );
}

/** Built on the primitive so it is not itself guarded. */
function DiscardPrompt({
  open,
  onKeep,
  onDiscard,
}: {
  open: boolean;
  onKeep: () => void;
  onDiscard: () => void;
}) {
  return (
    <DialogPrimitive.Root open={open} onOpenChange={(next) => !next && onKeep()}>
      {/* Opens over another dialog, which gets no second backdrop. */}
      <DialogContent
        className="ring-1 ring-foreground/15 shadow-2xl sm:max-w-md"
        showCloseButton={false}
      >
        <DialogHeader>
          <DialogTitle>Discard what you typed?</DialogTitle>
          <DialogDescription>
            It has not been saved and will be lost.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline_without_border" onClick={onKeep}>
            Keep editing
          </Button>
          <Button variant="destructive" onClick={onDiscard}>
            Discard
          </Button>
        </DialogFooter>
      </DialogContent>
    </DialogPrimitive.Root>
  );
}

function DialogTrigger({ ...props }: DialogPrimitive.Trigger.Props) {
  return <DialogPrimitive.Trigger data-slot="dialog-trigger" {...props} />;
}

function DialogPortal({ ...props }: DialogPrimitive.Portal.Props) {
  return <DialogPrimitive.Portal data-slot="dialog-portal" {...props} />;
}

function DialogClose({ ...props }: DialogPrimitive.Close.Props) {
  return <DialogPrimitive.Close data-slot="dialog-close" {...props} />;
}

function DialogOverlay({
  className,
  ...props
}: DialogPrimitive.Backdrop.Props) {
  return (
    <DialogPrimitive.Backdrop
      data-slot="dialog-overlay"
      className={cn(
        "fixed inset-0 isolate z-50 bg-black/10 duration-100 supports-backdrop-filter:backdrop-blur-xs data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0",
        className,
      )}
      {...props}
    />
  );
}

function DialogContent({
  className,
  children,
  showCloseButton = true,
  ...props
}: DialogPrimitive.Popup.Props & {
  showCloseButton?: boolean;
}) {
  const onInput = React.useContext(DialogInputContext);
  return (
    <DialogPortal>
      <DialogOverlay />
      <DialogPrimitive.Popup
        data-slot="dialog-content"
        onInput={onInput}
        className={cn(
          "fixed top-1/2 start-1/2 [--dialog-pad:--spacing(6)] p-(--dialog-pad) z-50 ring ring-muted-foreground/5! rounded-md  bg-card/97 backdrop-blur-3xl grid w-full max-w-[calc(100%-2rem)] -translate-x-1/2 rtl:translate-x-1/2 -translate-y-1/2 gap-4 text-sm text-popover-foreground duration-100 outline-none sm:max-w-sm data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95",
          className,
        )}
        {...props}
      >
        {children}
        {showCloseButton && (
          <DialogPrimitive.Close
            data-slot="dialog-close"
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
          </DialogPrimitive.Close>
        )}
      </DialogPrimitive.Popup>
    </DialogPortal>
  );
}

function DialogHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="dialog-header"
      className={cn(
        // A full-bleed bar: it cancels the content padding (--dialog-pad). A dialog that drops that
        // padding sets the variable to 0 instead of using p-0, and the bar keeps its own inset.
        "-mx-(--dialog-pad) -mt-(--dialog-pad) flex flex-col gap-2 rounded-t-md border-b border-border/30 bg-card px-[max(var(--dialog-pad),1rem)] py-4 pe-12",
        className,
      )}
      {...props}
    />
  );
}

function DialogFooter({
  className,
  showCloseButton = false,
  children,
  ...props
}: React.ComponentProps<"div"> & {
  showCloseButton?: boolean;
}) {
  return (
    <div
      data-slot="dialog-footer"
      className={cn(
        "-mx-(--dialog-pad) -mb-(--dialog-pad) flex flex-col-reverse gap-2 rounded-b-md border-t border-border/30 bg-card px-[max(var(--dialog-pad),1rem)] py-4 sm:flex-row sm:justify-end",
        className,
      )}
      {...props}
    >
      {children}
      {showCloseButton && (
        <DialogPrimitive.Close render={<Button variant="outline" />}>
          Close
        </DialogPrimitive.Close>
      )}
    </div>
  );
}

function DialogTitle({ className, ...props }: DialogPrimitive.Title.Props) {
  return (
    <DialogPrimitive.Title
      data-slot="dialog-title"
      className={cn(
        // Sits one step below a page title (text-3xl) so a modal never
        // outranks the page it floats over — same size/weight as
        // SectionHeading's h2 (see docs/architecture/design-tokens.md).
        "font-heading text-xl tracking-tight leading-tight font-medium",
        className,
      )}
      {...props}
    />
  );
}

function DialogDescription({
  className,
  ...props
}: DialogPrimitive.Description.Props) {
  return (
    <DialogPrimitive.Description
      data-slot="dialog-description"
      className={cn(
        "text-sm text-muted-foreground *:[a]:underline *:[a]:underline-offset-3 *:[a]:hover:text-foreground",
        className,
      )}
      {...props}
    />
  );
}

export {
  Dialog,
  DiscardPrompt,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogOverlay,
  DialogPortal,
  DialogTitle,
  DialogTrigger,
};
