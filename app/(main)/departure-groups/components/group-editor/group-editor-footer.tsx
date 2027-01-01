"use client";

import { useDataLabel } from "@/lib/i18n/use-data-label";
import { AlertCircle, Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface GroupEditorFooterProps {
  isWorking: boolean;
  isFirstStep: boolean;
  isLastStep: boolean;
  /** One line about the open step or a failed create; null when there is nothing to say. */
  hint: { tone: "error" | "info"; text: string } | null;
  onCancel: () => void;
  onBack: () => void;
  onContinue: () => void;
  onCreate: () => void;
}

const HINT_ID = "group-editor-hint";

/**
 * The editor's actions, at the foot of the stepper card and kept in view.
 *
 * One row on wide screens: Cancel, the hint, then Back and the main action. On
 * a phone: the hint on its own line, then Cancel, Back and the main action
 * filling the rest of one row. The same elements are re-ordered with CSS, not
 * duplicated.
 */
export function GroupEditorFooter({
  isWorking,
  isFirstStep,
  isLastStep,
  hint,
  onCancel,
  onBack,
  onContinue,
  onCreate,
}: GroupEditorFooterProps) {
  const say = useDataLabel();
  return (
    <div
      className={cn(
        "sticky bottom-0 z-20 flex flex-wrap items-center gap-2 rounded-br-md px-3 py-3 @max-3xl:rounded-bl-md",
        "border-t border-border/50 bg-card/90 backdrop-blur-md",
        "sm:flex-nowrap sm:gap-3 sm:px-5",
      )}
    >
      {hint ? (
        <p
          id={HINT_ID}
          role={hint.tone === "error" ? "alert" : "status"}
          className={cn(
            "order-1 flex min-w-0 basis-full items-center gap-1.5 text-xs font-medium sm:order-2 sm:flex-1 sm:basis-0",
            hint.tone === "error" ? "text-destructive" : "text-muted-foreground",
          )}
        >
          <AlertCircle className="size-3.5 shrink-0" aria-hidden />
          <span className="line-clamp-2">{hint.text}</span>
        </p>
      ) : (
        <span className="hidden sm:order-2 sm:block sm:flex-1" />
      )}

      {/* Wraps to its own line only when a long label will not fit beside Cancel. */}
      <div className="order-3 flex flex-1 items-center justify-end gap-2 sm:flex-none">
        {!isFirstStep ? (
          <Button type="button" variant="ghost" onClick={onBack} disabled={isWorking}>
            {say("Back")}
          </Button>
        ) : null}

        {!isLastStep ? (
          <Button
            type="button"
            onClick={onContinue}
            aria-describedby={hint ? HINT_ID : undefined}
            className="flex-1 sm:flex-none"
          >
            {say("Continue")}
          </Button>
        ) : (
          <Button
            type="button"
            disabled={isWorking}
            onClick={onCreate}
            aria-describedby={hint ? HINT_ID : undefined}
            className="flex-1 sm:flex-none"
          >
            {isWorking ? <Loader2 className="animate-spin" aria-hidden /> : null}
            {isWorking ? (
              say("Creating…")
            ) : (
              <>
                {/* The full label does not fit beside Cancel and Back on a phone. */}
                <span className="sm:hidden">{say("Create group")}</span>
                <span className="hidden sm:inline">{say("Create departure group")}</span>
              </>
            )}
          </Button>
        )}
      </div>

      <Button
        type="button"
        variant="ghost"
        onClick={onCancel}
        className="order-2 sm:order-1"
      >
        {say("Cancel")}
      </Button>
    </div>
  );
}
