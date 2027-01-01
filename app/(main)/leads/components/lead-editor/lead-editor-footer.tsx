"use client";

import { useDataLabel } from "@/lib/i18n/use-data-label";
import { AlertCircle } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { UI_ICON, UI_ROW } from "@/design-tokens";

interface LeadEditorFooterProps {
  isWorking: boolean;
  isFirstStep: boolean;
  isLastStep: boolean;
  /** One line about the open step or a failed create; null when there is nothing to say. */
  hint: { tone: "error" | "info"; text: string } | null;
  onCancel: () => void;
  onBack: () => void;
  onContinue: () => void;
  onCreate: () => void;
  onCreateAndAddAnother: () => void;
}

const HINT_ID = "lead-editor-hint";

/**
 * The editor's actions, at the foot of the stepper card and kept in view.
 *
 * One row on wide screens: Cancel, the hint, then Back and the main action.
 * On a phone: the hint, then the main action (full width), then Cancel. The
 * same elements are re-ordered with CSS, not duplicated.
 */
export function LeadEditorFooter({
  isWorking,
  isFirstStep,
  isLastStep,
  hint,
  onCancel,
  onBack,
  onContinue,
  onCreate,
  onCreateAndAddAnother,
}: LeadEditorFooterProps) {
  const say = useDataLabel();
  return (
    <div
      className={cn(
        "sticky bottom-0 z-20 flex flex-col gap-2 rounded-br-md px-3 py-3 @max-3xl:rounded-bl-md",
        "border-t border-border/50 bg-card/90 backdrop-blur-md",
        "sm:flex-row sm:items-center sm:gap-3 sm:px-5",
      )}
    >
      {hint ? (
        <p
          id={HINT_ID}
          role={hint.tone === "error" ? "alert" : "status"}
          className={cn(
            "order-1 flex min-w-0 items-center gap-1.5 text-xs font-medium sm:order-2 sm:flex-1",
            hint.tone === "error"
              ? "text-destructive"
              : "text-muted-foreground",
          )}
        >
          <AlertCircle className={`${UI_ICON.sm} shrink-0`} aria-hidden />
          <span className="line-clamp-2">{say(hint.text)}</span>
        </p>
      ) : (
        <span className="hidden sm:order-2 sm:block sm:flex-1" />
      )}

      <div className={`${UI_ROW.actions} order-2 sm:order-3 sm:flex-nowrap`}>
        {!isFirstStep ? (
          <Button
            type="button"
            variant="ghost"
            onClick={onBack}
            disabled={isWorking}
          >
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
          <>
            <Button
              type="button"
              variant="outline_without_border"
              disabled={isWorking}
              onClick={onCreateAndAddAnother}
              className="flex-1 sm:flex-none"
            >
              {say("Create and add another")}
            </Button>
            <Button
              type="button"
              disabled={isWorking}
              onClick={onCreate}
              className="flex-1 sm:flex-none"
            >
              {isWorking ? say("Creating…") : say("Create lead")}
            </Button>
          </>
        )}
      </div>

      <Button
        type="button"
        variant="ghost"
        onClick={onCancel}
        className="order-3 self-start sm:order-1 sm:self-auto"
      >
        {say("Cancel")}
      </Button>
    </div>
  );
}
