import { TriangleAlert } from "lucide-react";
import { UI_FEEDBACK, UI_ICON } from "@/design-tokens";
import { cn } from "@/lib/utils";

/** A failed save or load, in the same banner Departure Groups dialogs use. */
export function SettingsError({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  if (!children) return null;

  return (
    <div role="alert" className={cn(UI_FEEDBACK.errorBanner, className)}>
      <TriangleAlert aria-hidden="true" className={UI_ICON.lead} />
      <span>{children}</span>
    </div>
  );
}
