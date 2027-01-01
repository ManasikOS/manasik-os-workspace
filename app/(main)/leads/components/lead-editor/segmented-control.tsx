"use client";

import { useDataLabel } from "@/lib/i18n/use-data-label";
import { cn } from "@/lib/utils";

/** A row of mutually exclusive choices, all visible at once. */
export function SegmentedControl<T extends string>({
  label,
  required,
  value,
  options,
  onChange,
}: {
  label: string;
  required?: boolean;
  value: T;
  /** `activeClass` overrides the selected look, e.g. with a status tone. */
  options: { value: T; label: string; activeClass?: string }[];
  onChange: (value: T) => void;
}) {
  const say = useDataLabel();
  return (
    <fieldset>
      <legend className="pb-1 text-sm text-foreground">
        {say(label)}
        {required && <span className="text-destructive"> *</span>}
      </legend>
      <div className="grid grid-cols-3 gap-1.5 rounded-sm bg-card p-1 shadow-sm dark:bg-input/10">
        {options.map((option) => {
          const selected = option.value === value;
          return (
            <button
              key={option.value}
              type="button"
              aria-pressed={selected}
              onClick={() => onChange(option.value)}
              className={cn(
                "rounded-sm px-2 py-1.5 text-sm font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-primary/40",
                selected
                  ? (option.activeClass ?? "bg-primary/10 text-primary")
                  : "text-muted-foreground hover:bg-muted/60 hover:text-foreground",
              )}
            >
              {say(option.label)}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}
