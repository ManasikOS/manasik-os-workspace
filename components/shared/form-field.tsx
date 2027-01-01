"use client";

import { useDataLabel } from "@/lib/i18n/use-data-label";
import { createContext, useContext, useId, type ReactNode } from "react";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupText,
} from "@/components/ui/input-group";
import { cn } from "@/lib/utils";
import { UI_STACK, UI_TEXT } from "@/design-tokens";

/** Lets a picker inside a `Field` take its name from the field's visible label. */
const FieldLabelContext = createContext<string | undefined>(undefined);

/** A labelled input with its error or hint underneath. */
export function Field({
  label,
  required,
  error,
  hint,
  className,
  children,
}: {
  label: string;
  required?: boolean;
  error?: string;
  hint?: string;
  className?: string;
  children: ReactNode;
}) {
  const say = useDataLabel();
  const labelId = useId();
  return (
    <div className={cn(UI_STACK.field, className)}>
      <InputGroup>
        <InputGroupAddon align="block-start">
          <InputGroupText id={labelId}>
            {say(label)}
            {required && <span className="text-destructive"> *</span>}
          </InputGroupText>
        </InputGroupAddon>
        <FieldLabelContext value={labelId}>{children}</FieldLabelContext>
      </InputGroup>
      {error ? (
        <span role="alert" className={UI_TEXT.errorCaption}>
          {say(error)}
        </span>
      ) : hint ? (
        <span className={UI_TEXT.caption}>{say(hint)}</span>
      ) : null}
    </div>
  );
}

type Option = { value: string; label: string };

/**
 * A picker for one value out of a list: a dropdown menu with a check mark on the
 * chosen one. Typing a letter jumps to the matching option.
 */
export function SelectMenu({
  value,
  options,
  onChange,
  label,
}: {
  value: string;
  options: Option[];
  onChange: (value: string) => void;
  /** Accessible name. Inside a `Field`, the field's own label is used. */
  label?: string;
}) {
  const say = useDataLabel();
  const fieldLabelId = useContext(FieldLabelContext);
  const name = label
    ? { "aria-label": label }
    : { "aria-labelledby": fieldLabelId };

  return (
    <Select
      items={options.map((option) => ({ ...option, label: say(option.label) }))}
      value={value}
      onValueChange={(next) => next !== null && onChange(next as string)}
    >
      <SelectTrigger
        {...name}
        // The group draws its focus ring from this slot.
        data-slot="input-group-control"
        className="w-full data-[size=default]:h-auto rounded-sm border-gray-200/30 bg-card/70 px-2 py-3 text-left dark:border-card/40 dark:bg-gray-100/3"
      >
        <SelectValue placeholder={say("Select...")} />
      </SelectTrigger>
      <SelectContent>
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {say(option.label)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
