import { useId } from "react";

import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { UI_ROW, UI_STACK, UI_TEXT } from "@/design-tokens";
import { cn } from "@/lib/utils";

const LAYOUT = {
  stack: "flex flex-col gap-2",
  inline: "flex flex-wrap gap-x-4 gap-y-2",
  /** Each choice in its own bordered tile, for options that need explaining. */
  cards: "grid grid-cols-1 gap-2 sm:grid-cols-2",
} as const;

/** A labelled single choice, each option with an optional line explaining it. */
export function RadioField<T extends string>({
  label,
  options,
  value,
  onChange,
  disabled,
  layout = "stack",
}: {
  label: string;
  options: { value: T; title: string; hint?: string }[];
  value: T;
  onChange: (next: T) => void;
  disabled?: boolean;
  layout?: keyof typeof LAYOUT;
}) {
  const labelId = useId();

  return (
    <div className={UI_STACK.sm}>
      <span id={labelId} className={UI_TEXT.labelMuted}>
        {label}
      </span>
      <RadioGroup
        aria-labelledby={labelId}
        value={value}
        onValueChange={(next) => onChange(next as T)}
        disabled={disabled}
        className={LAYOUT[layout]}
      >
        {options.map((option) => (
          <label
            key={option.value}
            className={cn(
              UI_ROW.default,
              UI_TEXT.body,
              "cursor-pointer",
              option.hint && "items-start",
              layout === "cards" && "rounded-sm border border-border/40 p-3 has-data-checked:border-primary has-data-checked:bg-primary/5",
            )}
          >
            <RadioGroupItem value={option.value} className={option.hint ? "mt-0.5" : undefined} />
            <span className={UI_STACK.xxs}>
              <span className={layout === "cards" ? "font-medium" : undefined}>{option.title}</span>
              {option.hint && <span className={UI_TEXT.meta}>{option.hint}</span>}
            </span>
          </label>
        ))}
      </RadioGroup>
    </div>
  );
}
