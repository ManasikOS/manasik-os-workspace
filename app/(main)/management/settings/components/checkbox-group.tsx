import { useId } from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { UI_ROW, UI_STACK, UI_TEXT } from "@/design-tokens";

/** A labelled, wrapping set of checkboxes. */
export function CheckboxGroup({
  label,
  options,
  selected,
  onToggle,
  disabled,
  error,
  hint,
  columns = false,
}: {
  label: string;
  options: { value: string; label: string }[];
  selected: string[];
  onToggle: (value: string) => void;
  disabled?: boolean;
  error?: string;
  hint?: string;
  /** Two aligned columns, for long labels. */
  columns?: boolean;
}) {
  const labelId = useId();

  return (
    <div role="group" aria-labelledby={labelId} className={UI_STACK.sm}>
      <span id={labelId} className={UI_TEXT.labelMuted}>
        {label}
      </span>
      {hint && <p className={UI_TEXT.meta}>{hint}</p>}
      <div className={columns ? "grid grid-cols-1 gap-2 sm:grid-cols-2" : "flex flex-wrap gap-x-4 gap-y-2"}>
        {options.map((option) => (
          <label key={option.value} className={`${UI_ROW.default} ${UI_TEXT.body} cursor-pointer`}>
            <Checkbox
              checked={selected.includes(option.value)}
              onCheckedChange={() => onToggle(option.value)}
              disabled={disabled}
            />
            {option.label}
          </label>
        ))}
      </div>
      {error && <p className={UI_TEXT.error}>{error}</p>}
    </div>
  );
}
