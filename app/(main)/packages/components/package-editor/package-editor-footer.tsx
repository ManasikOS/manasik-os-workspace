"use client";

import { AlertCircle } from "lucide-react";

import { Button } from "@/components/ui/button";
import { TONE_TEXT } from "@/lib/ui/tone";
import { cn } from "@/lib/utils";
import { UI_ROW, UI_STACK } from "@/design-tokens";

const STEP_PROBLEM_ID = "package-editor-step-problem";

interface PackageEditorFooterProps {
  isLive: boolean;
  isDirty: boolean;
  /** The package already has a row in the database. */
  hasSavedPackage: boolean;
  isWorking: boolean;
  isFirstStep: boolean;
  isLastStep: boolean;
  /** The open step is complete. When it is not, Continue and Publish still work: they show what is missing. */
  isStepValid: boolean;
  /** The first message about the open step, shown while it is incomplete. */
  stepProblem: string | undefined;
  onCancel: () => void;
  onBack: () => void;
  onContinue: () => void;
  onSave: () => void;
  onPublish: () => void;
}

/**
 * The editor's actions, at the foot of the stepper card and kept in view.
 *
 * One row on wide screens: Cancel and the save status on the left, the problem
 * note and the step buttons on the right. On a phone it is three short rows in
 * the order they are used: the problem note, then Back and the main action
 * (full width, easy to reach), then Cancel, the save status and Save draft.
 * The same elements are re-ordered with CSS, not duplicated.
 */
export function PackageEditorFooter({
  isLive,
  isDirty,
  hasSavedPackage,
  isWorking,
  isFirstStep,
  isLastStep,
  isStepValid,
  stepProblem,
  onCancel,
  onBack,
  onContinue,
  onSave,
  onPublish,
}: PackageEditorFooterProps) {
  const saveStatus = isDirty
    ? hasSavedPackage
      ? "Unsaved changes"
      : "Not saved yet"
    : hasSavedPackage
      ? "All changes saved"
      : "";
  const saveLabel = isLive ? "Save changes" : "Save draft";
  const describedBy = isStepValid ? undefined : STEP_PROBLEM_ID;
  const showSaveButton = !(isLive && isLastStep);

  // On wide screens the first item of the right-hand group takes the free space
  // (auto left margin), so the whole group sits at the right edge of the bar.
  const pushRight = "sm:ml-auto";
  const problemEdge = !isStepValid ? pushRight : "";
  const backEdge = isStepValid && !isFirstStep ? pushRight : "";
  const saveEdge = isStepValid && isFirstStep && showSaveButton ? pushRight : "";
  const mainEdge = isStepValid && isFirstStep && !showSaveButton ? pushRight : "";

  return (
    <div
      className={cn(
        UI_STACK.sm, "sticky bottom-0 z-20 rounded-br-md px-3 py-3 @max-3xl:rounded-bl-md",
        "border-t border-border/50 bg-card/90 backdrop-blur-md",
        "sm:flex-row sm:flex-wrap sm:items-center sm:gap-3 sm:px-5",
      )}
    >
      {!isStepValid ? (
        <span
          id={STEP_PROBLEM_ID}
          role="status"
          className={cn(
            UI_ROW.icon, "order-1 min-w-0 text-xs font-medium text-destructive sm:order-4",
            problemEdge,
          )}
        >
          <AlertCircle className="size-3.5 shrink-0" aria-hidden />
          <span className="line-clamp-1 sm:line-clamp-2">
            {stepProblem ?? "Complete the required fields to continue"}
          </span>
        </span>
      ) : null}

      {/* Phone: Back and the main action. Wide screens: the children join the bar directly (`contents`). */}
      <div className={`${UI_ROW.default} order-2 sm:contents`}>
        {!isFirstStep ? (
          <Button
            type="button"
            variant="ghost"
            onClick={onBack}
            className={cn("sm:order-5", backEdge)}
          >
            Back
          </Button>
        ) : null}

        {!isLastStep ? (
          <Button
            type="button"
            onClick={onContinue}
            aria-describedby={describedBy}
            className={cn("flex-1 sm:order-7 sm:flex-none", mainEdge)}
          >
            Continue
          </Button>
        ) : isLive ? (
          <Button
            type="button"
            disabled={isWorking || !isDirty}
            onClick={onSave}
            className={cn("flex-1 sm:order-7 sm:flex-none", mainEdge)}
          >
            {isWorking ? "Saving…" : "Save changes"}
          </Button>
        ) : (
          <Button
            type="button"
            disabled={isWorking}
            onClick={onPublish}
            aria-describedby={describedBy}
            className={cn("flex-1 sm:order-7 sm:flex-none", mainEdge)}
          >
            {isWorking ? "Publishing…" : "Publish package"}
          </Button>
        )}
      </div>

      {/* Phone: Cancel, the save status and Save draft. Wide screens: they join the bar directly. */}
      <div className={`${UI_ROW.default} order-3 justify-between sm:contents`}>
        <Button
          type="button"
          variant="ghost"
          onClick={onCancel}
          className="sm:order-1"
        >
          Cancel
        </Button>
        <p
          role="status"
          className={cn(
            "min-w-0 flex-1 truncate text-center text-xs font-medium sm:order-2 sm:flex-none sm:text-left",
            isDirty ? TONE_TEXT.warning : "text-muted-foreground",
          )}
        >
          {saveStatus}
        </p>
        {showSaveButton ? (
          <Button
            type="button"
            variant="outline_without_border"
            // A new package can be saved as a draft before anything is changed.
            disabled={isWorking || (!isDirty && hasSavedPackage)}
            onClick={onSave}
            className={cn("sm:order-6", saveEdge)}
          >
            {isWorking ? "Saving…" : saveLabel}
          </Button>
        ) : null}
      </div>
    </div>
  );
}
