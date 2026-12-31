import { UI_TEXT } from "@/design-tokens";
import { cn } from "@/lib/utils";

/**
 * The essential consequence, beside the commit button at every width: who
 * changes, what changes, and whether money moves now or on approval. The wider
 * impact rail holds the breakdown.
 */
export default function CommitConsequence({
  who,
  what,
  money,
  className,
}: {
  who: string;
  what: string;
  money: React.ReactNode;
  className?: string;
}) {
  return (
    <p
      aria-live="polite"
      className={cn(UI_TEXT.meta, "min-w-0 text-left", className)}
    >
      <span className="font-medium text-foreground">{who}</span>
      {what && ` · ${what}`}
      <span className="block">{money}</span>
    </p>
  );
}
