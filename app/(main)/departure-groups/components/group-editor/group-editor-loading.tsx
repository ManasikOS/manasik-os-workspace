import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

import { GROUP_EDITOR_STEPS } from "./group-editor-steps";
import { UI_STACK } from "@/design-tokens";

/** Shown while the group editor page is being prepared. Matches the heading and the stepper card. */
export default function GroupEditorLoading() {
  return (
    <div className={`${UI_STACK.card} mx-auto w-full pb-6`}>
      <div className={UI_STACK.sm}>
        <Skeleton className="h-4 w-48" />
        <Skeleton className="h-8 w-64" />
      </div>
      <Card className="@container gap-0 p-0">
        <div className="flex flex-col @3xl:flex-row">
          <div className="border-b border-border/50 px-5 py-4 @3xl:hidden">
            <Skeleton className="h-8 w-full" />
          </div>
          <div className="hidden w-60 shrink-0 flex-col gap-4 rounded-l-md border-r border-border/50 bg-muted/30 p-3 @3xl:flex">
            {GROUP_EDITOR_STEPS.map((step) => (
              <div key={step.id} className="flex items-center gap-3 px-3 py-2">
                <Skeleton className="size-8 rounded-full" />
                <Skeleton className="h-3 w-24" />
              </div>
            ))}
          </div>
          <div className={`${UI_STACK.card} min-w-0 flex-1 p-5`}>
            <div className={UI_STACK.xs}>
              <Skeleton className="h-6 w-56" />
              <Skeleton className="h-4 w-80 max-w-full" />
            </div>
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-20 w-full" />
            <Skeleton className="h-20 w-full" />
          </div>
        </div>
      </Card>
    </div>
  );
}
