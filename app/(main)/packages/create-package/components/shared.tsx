"use client";

import type { ComponentProps, Dispatch, ReactNode, SetStateAction } from "react";
import { ChevronDown, MoveDown, MoveUp, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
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
  InputGroupTextarea,
} from "@/components/ui/input-group";
import { jsonEqual } from "@/lib/packages/change-diff";
import { PACKAGE_LIMITS } from "@/lib/validations/packages";

import type { PackageFormData } from "../types";
import { UI_ICON, UI_STACK, UI_TEXT } from "@/design-tokens";

/** A whole number between 0 and `max` (the server's bounds), or `""` while the box is empty. */
export function parseCount(raw: string, max: number = PACKAGE_LIMITS.maxCount): number | "" {
  const parsed = parseInt(raw, 10);
  return Number.isNaN(parsed) ? "" : Math.min(max, Math.max(0, parsed));
}

/** Asks before a ready-made list overwrites one the person has changed. */
export const confirmReplace = (current: unknown[], next: unknown[], what: string) =>
  current.length === 0 ||
  jsonEqual(current, next) ||
  window.confirm(`Replace your current ${what} with this preset? Your changes to it will be lost.`);

export function FieldLabel({ label, required }: { label: ReactNode; required?: boolean }) {
  return (
    <InputGroupAddon align="block-start">
      <InputGroupText>
        {label}
        {required ? <span className="text-destructive">*</span> : null}
      </InputGroupText>
    </InputGroupAddon>
  );
}

/** A control with its error message, or its hint while there is no error, underneath. */
export function Field({ error, hint, children }: { error?: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <div className={UI_STACK.field}>
      {children}
      {error ? (
        <p className={UI_TEXT.error}>{error}</p>
      ) : hint ? (
        <p className={UI_TEXT.meta}>{hint}</p>
      ) : null}
    </div>
  );
}

export function TextField({
  label,
  required,
  ...props
}: ComponentProps<"input"> & { label: string; required?: boolean }) {
  return (
    <InputGroup>
      <FieldLabel label={label} required={required} />
      <InputGroupInput aria-label={label} {...props} />
    </InputGroup>
  );
}

export function TextAreaField({
  label,
  required,
  groupClassName,
  ...props
}: ComponentProps<"textarea"> & { label: string; required?: boolean; groupClassName?: string }) {
  return (
    <InputGroup className={groupClassName}>
      <FieldLabel label={label} required={required} />
      <InputGroupTextarea aria-label={label} maxLength={PACKAGE_LIMITS.longText} {...props} />
    </InputGroup>
  );
}

/** A dropdown drawn like a text box. The box is `inert`, so the trigger is the only tab stop. */
export function SelectField<T extends string>({
  label,
  required,
  value,
  options,
  onSelect,
  invalid,
  placeholder,
  inputClassName = "cursor-pointer text-xs",
  contentClassName,
  itemClassName,
}: {
  label: string;
  required?: boolean;
  value: string;
  options: readonly T[];
  onSelect: (value: T) => void;
  invalid?: boolean;
  placeholder?: string;
  inputClassName?: string;
  contentClassName?: string;
  itemClassName?: string;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className="w-full cursor-pointer rounded-sm text-start focus-visible:ring-1 focus-visible:ring-ring"
        aria-label={`${label}: ${value}`}
        aria-invalid={invalid || undefined}
      >
        <InputGroup inert>
          <InputGroupAddon align="block-start">
            <InputGroupText>
              {label}
              {required ? <span className="text-destructive">*</span> : null}
            </InputGroupText>
            <ChevronDown className={`${UI_ICON.smMuted} ml-auto mr-2`} />
          </InputGroupAddon>
          <InputGroupInput
            readOnly
            value={value}
            placeholder={placeholder}
            aria-invalid={invalid || undefined}
            className={inputClassName}
          />
        </InputGroup>
      </DropdownMenuTrigger>
      <DropdownMenuContent className={contentClassName}>
        {options.map((option) => (
          <DropdownMenuItem key={option} selected={option === value} onClick={() => onSelect(option)} className={itemClassName}>
            {option}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Move up, move down and delete buttons of one row in an ordered list. */
export function RowActions({
  noun,
  number,
  index,
  count,
  onMove,
  onRemove,
  keepOne = false,
}: {
  noun: string;
  number: number;
  index: number;
  count: number;
  onMove: (index: number, offset: -1 | 1) => void;
  onRemove: (index: number) => void;
  /** The last remaining row cannot be deleted. */
  keepOne?: boolean;
}) {
  const shared = { type: "button", variant: "ghost", size: "icon-xs" } as const;
  return (
    <>
      <Button
        {...shared}
        className="min-h-0 px-0"
        aria-label={`Move ${noun} ${number} up`}
        onClick={() => onMove(index, -1)}
        disabled={index === 0}
      >
        <MoveUp />
      </Button>
      <Button
        {...shared}
        className="min-h-0 px-0"
        aria-label={`Move ${noun} ${number} down`}
        onClick={() => onMove(index, 1)}
        disabled={index === count - 1}
      >
        <MoveDown />
      </Button>
      <Button
        {...shared}
        className="min-h-0 px-0 hover:text-destructive"
        aria-label={`Delete ${noun} ${number}`}
        onClick={() => onRemove(index)}
        disabled={keepOne && count <= 1}
      >
        <Trash2 />
      </Button>
    </>
  );
}

type ListKey =
  | "itinerary"
  | "paymentMilestones"
  | "transportRequirements"
  | "documentRequirements"
  | "groupReadinessChecklist";

/** Add, delete, edit and reorder for one of the form's row lists. `tidy` runs after rows are deleted or moved. */
export function useListEditor<K extends ListKey>(
  key: K,
  setFormData: Dispatch<SetStateAction<PackageFormData>>,
  tidy: (list: PackageFormData[K][number][]) => PackageFormData[K][number][] = (list) => list,
) {
  type Item = PackageFormData[K][number];
  const change = (next: (list: Item[]) => Item[]) =>
    setFormData((prev) => ({ ...prev, [key]: next(prev[key] as Item[]) }));

  return {
    add: (item: Item) => change((list) => [...list, item]),
    remove: (index: number) => change((list) => tidy(list.filter((_, i) => i !== index))),
    update: (index: number, patch: Partial<Item>) =>
      change((list) => list.map((item, i) => (i === index ? { ...item, ...patch } : item))),
    move: (index: number, offset: -1 | 1) =>
      change((list) => {
        const target = index + offset;
        if (target < 0 || target >= list.length) return list;
        const copy = [...list];
        [copy[index], copy[target]] = [copy[target], copy[index]];
        return tidy(copy);
      }),
  };
}
