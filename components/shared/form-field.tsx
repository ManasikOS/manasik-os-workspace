"use client";

import type { ReactNode } from "react";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
} from "@/components/ui/input-group";
import { cn } from "@/lib/utils";
import { UI_STACK, UI_TEXT } from "@/design-tokens";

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
  return (
    <div className={cn(UI_STACK.field, className)}>
      <InputGroup>
        <InputGroupAddon align="block-start">
          <InputGroupText>
            {label}
            {required && <span className="text-destructive"> *</span>}
          </InputGroupText>
        </InputGroupAddon>
        {children}
      </InputGroup>
      {error ? (
        <span role="alert" className={UI_TEXT.errorCaption}>
          {error}
        </span>
      ) : hint ? (
        <span className={UI_TEXT.caption}>{hint}</span>
      ) : null}
    </div>
  );
}

export function SelectMenu({
  value,
  options,
  onChange,
  label,
}: {
  value: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
  /** Accessible name, for a field whose visible label is not tied to the input. */
  label?: string;
}) {
  const selected = options.find((option) => option.value === value);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="w-full">
        <InputGroupInput
          aria-label={label}
          value={selected?.label ?? "Select..."}
          readOnly
          className="w-full cursor-pointer"
        />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="min-w-48">
        {options.map((option) => (
          <DropdownMenuItem key={option.value} onClick={() => onChange(option.value)}>
            {option.label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
