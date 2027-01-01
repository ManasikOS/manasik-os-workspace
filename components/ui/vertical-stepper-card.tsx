"use client";

import { useDataLabel } from "@/lib/i18n/use-data-label";
import { AlertCircle, CheckCircle2, Lock } from "lucide-react";
import type { ReactNode, Ref } from "react";

import { Card } from "@/components/ui/card";
import {
  HorizontalStepper,
  type HorizontalStepperStepState,
} from "@/components/ui/horizontal-stepper";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

export interface VerticalStepperStep {
  id: string;
  label: string;
  /** Shown under the heading of the content side while the step is open. */
  description?: string;
}

/** Same shape as the horizontal stepper's, so an editor can switch between them. */
export type VerticalStepperStepState = HorizontalStepperStepState;

interface VerticalStepperCardProps {
  steps: readonly VerticalStepperStep[];
  /** 0-based index of the open step. */
  activeStep: number;
  getStepState: (index: number) => VerticalStepperStepState;
  onStepSelect: (index: number) => void;
  /** Content of the open step. */
  children: ReactNode;
  /** Actions under the content. Give it `sticky bottom-0` to keep it in view. */
  footer?: ReactNode;
  /** The open step's heading, so the caller can move focus to it. */
  headingRef?: Ref<HTMLHeadingElement>;
  className?: string;
}

/**
 * One card for a multi-step form: every step listed down the left side, the
 * open step's heading, content and actions on the right.
 *
 * Like `HorizontalStepper`, it responds to the width it is given (a container
 * query), not the screen. Below 48rem the side list becomes that component's
 * "Step 2 of 4" bar above the content.
 */
export function VerticalStepperCard({
  steps,
  activeStep,
  getStepState,
  onStepSelect,
  children,
  footer,
  headingRef,
  className,
}: VerticalStepperCardProps) {
  const say = useDataLabel();
  const current = steps[activeStep];

  return (
    <Card className={cn("@container w-full scroll-mt-4 gap-0 p-0", className)}>
      <div className="flex flex-col @3xl:flex-row">
        <div className="border-b border-border/50 px-5 py-3 @3xl:hidden">
          <HorizontalStepper
            steps={[...steps]}
            activeStep={activeStep}
            getStepState={getStepState}
            onStepSelect={onStepSelect}
          />
        </div>

        <aside className="hidden w-60 shrink-0 rounded-s-md border-e border-border/50 bg-muted/30 @3xl:block">
          {/* Stays in view while a long step scrolls. */}
          <nav aria-label={say("Progress")} className="sticky top-0 p-3">
            <ol className="flex flex-col">
              {steps.map((step, index) => (
                <VerticalStepperItem
                  key={step.id}
                  label={step.label}
                  index={index}
                  isActive={index === activeStep}
                  isLast={index === steps.length - 1}
                  isBeforeActive={index < activeStep}
                  state={getStepState(index)}
                  onSelect={() => onStepSelect(index)}
                />
              ))}
            </ol>
          </nav>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="flex flex-col gap-0.5 px-5 pt-5">
            <h2
              ref={headingRef}
              tabIndex={-1}
              className="rounded-sm text-xl font-medium leading-tight tracking-tight outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
            >
              {current?.label}
            </h2>
            {current?.description ? (
              <p className="text-sm text-muted-foreground">
                {current.description}
              </p>
            ) : null}
          </header>

          {/* A container of its own, so step layouts can follow this width. */}
          <div className="@container min-h-80 flex-1 overflow-x-clip p-5">
            {children}
          </div>

          {footer}
        </div>
      </div>
    </Card>
  );
}

interface VerticalStepperItemProps {
  label: string;
  index: number;
  isActive: boolean;
  isLast: boolean;
  isBeforeActive: boolean;
  state: VerticalStepperStepState;
  onSelect: () => void;
}

function VerticalStepperItem({
  label,
  index,
  isActive,
  isLast,
  isBeforeActive,
  state,
  onSelect,
}: VerticalStepperItemProps) {
  const say = useDataLabel();
  const { isLocked, isCompleted, hasError = false, lockedReason } = state;

  const stepButton = (
    <button
      type="button"
      onClick={isLocked ? undefined : onSelect}
      disabled={isLocked}
      aria-current={isActive ? "step" : undefined}
      className={cn(
        "group flex w-full items-center gap-3 rounded-sm px-3 py-2 text-start outline-none transition-colors",
        "focus-visible:ring-2 focus-visible:ring-primary/40 disabled:opacity-100",
        isActive ? "bg-primary/6" : "hover:bg-muted/60",
        isLocked && "pointer-events-none opacity-50",
      )}
    >
      <span
        className={cn(
          "flex size-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold tabular-nums transition-colors",
          isActive
            ? "bg-primary-solid text-white ring-4 ring-primary/15"
            : hasError
              ? "bg-destructive/15 text-destructive"
              : isCompleted
                ? "bg-primary/15 text-primary"
                : "bg-muted text-muted-foreground",
        )}
      >
        {isLocked ? (
          <Lock className="size-3.5" aria-hidden />
        ) : hasError ? (
          <AlertCircle className="size-4" aria-hidden />
        ) : isCompleted && !isActive ? (
          <CheckCircle2 className="size-4" aria-hidden />
        ) : (
          index + 1
        )}
      </span>
      <span
        className={cn(
          "min-w-0 text-sm font-medium leading-tight transition-colors",
          isActive
            ? "text-primary"
            : hasError
              ? "text-destructive"
              : "text-muted-foreground group-hover:text-foreground",
        )}
      >
        {label}
      </span>
      {isCompleted && !isActive ? (
        <span className="sr-only">{say("completed")}</span>
      ) : null}
      {hasError ? <span className="sr-only">{say("has problems")}</span> : null}
      {isLocked ? <span className="sr-only">{say("locked")}</span> : null}
    </button>
  );

  return (
    <li className={cn("relative", !isLast && "pb-4")}>
      {isLocked && lockedReason ? (
        <Tooltip>
          <TooltipTrigger
            render={<span className="block cursor-not-allowed" tabIndex={0} />}
          >
            {stepButton}
          </TooltipTrigger>
          <TooltipContent side="right">{lockedReason}</TooltipContent>
        </Tooltip>
      ) : (
        stepButton
      )}
      {!isLast ? (
        // Joins this circle to the next, centred under them.
        <span
          aria-hidden
          className={cn(
            "absolute -bottom-1 start-7 top-12 w-px transition-colors",
            isBeforeActive || isCompleted ? "bg-primary/40" : "bg-border",
          )}
        />
      ) : null}
    </li>
  );
}
