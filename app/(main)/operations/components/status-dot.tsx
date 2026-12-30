import { UI_ROW, UI_TEXT } from "@/design-tokens";
import { TONE_BAR, type Tone } from "@/lib/ui/tone";
import { cn } from "@/lib/utils";

/** A dot plus plain text: a state without a tinted pill. The label carries the meaning. */
export default function StatusDot({
  tone,
  label,
  className,
}: {
  tone: Tone;
  label: string;
  className?: string;
}) {
  return (
    <span className={cn(UI_ROW.icon, UI_TEXT.meta, "shrink-0 whitespace-nowrap", className)}>
      <span aria-hidden="true" className={cn("size-1.5 shrink-0 rounded-full", TONE_BAR[tone])} />
      {label}
    </span>
  );
}
