"use client";

import * as React from "react";
import { ChevronDownIcon } from "lucide-react";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

/**
 * A one-of-many field, built on the dropdown menu so every list in the product
 * opens and behaves the same way, with a check mark on the chosen value.
 */

type Items =
  | ReadonlyArray<{ value: unknown; label: React.ReactNode }>
  | Record<string, React.ReactNode>;

const SelectContext = React.createContext<{
  value: unknown;
  select: (value: unknown) => void;
  label: React.ReactNode;
} | null>(null);

function useSelect() {
  const context = React.useContext(SelectContext);
  if (!context) throw new Error("Select parts must be inside <Select>.");
  return context;
}

/** The menu is unmounted while closed, so labels are read from the elements. */
function labelFromChildren(
  children: React.ReactNode,
  value: unknown,
): React.ReactNode {
  for (const child of React.Children.toArray(children)) {
    if (!React.isValidElement<{ value?: unknown; children?: React.ReactNode }>(child)) {
      continue;
    }
    if (child.type === SelectItem) {
      if (child.props.value === value) return child.props.children;
      continue;
    }
    const found = labelFromChildren(child.props.children, value);
    if (found !== undefined) return found;
  }
  return undefined;
}

function labelFromItems(items: Items, value: unknown): React.ReactNode {
  return Array.isArray(items)
    ? items.find((item) => item.value === value)?.label
    : (items as Record<string, React.ReactNode>)[String(value)];
}

function Select({
  items,
  value: controlled,
  defaultValue = null,
  onValueChange,
  disabled,
  children,
}: {
  items?: Items;
  value?: unknown;
  defaultValue?: unknown;
  // Callers narrow this to their own union, so it cannot be `unknown`.
  onValueChange?: (value: any) => void; // eslint-disable-line @typescript-eslint/no-explicit-any
  disabled?: boolean;
  children: React.ReactNode;
}) {
  const [uncontrolled, setUncontrolled] = React.useState(defaultValue);
  const value = controlled === undefined ? uncontrolled : controlled;
  const select = (next: unknown) => {
    if (next === value) return;
    setUncontrolled(next);
    onValueChange?.(next);
  };
  const label =
    (items && labelFromItems(items, value)) ??
    labelFromChildren(children, value);

  return (
    <SelectContext value={{ value, select, label }}>
      <DropdownMenu disabled={disabled}>{children}</DropdownMenu>
    </SelectContext>
  );
}

function SelectValue({
  placeholder,
  children,
  className,
}: {
  placeholder?: React.ReactNode;
  children?: React.ReactNode | ((value: any) => React.ReactNode); // eslint-disable-line @typescript-eslint/no-explicit-any
  className?: string;
}) {
  const { value, label } = useSelect();
  const empty = value === null || value === undefined || value === "";
  return (
    <span
      data-slot="select-value"
      data-placeholder={empty ? "" : undefined}
      className={className}
    >
      {typeof children === "function"
        ? children(value)
        : (children ?? label ?? (empty ? placeholder : String(value)))}
    </span>
  );
}

function SelectTrigger({
  className,
  children,
  size = "default",
  ...props
}: React.ComponentProps<typeof DropdownMenuTrigger> & {
  size?: "default" | "sm";
}) {
  return (
    <DropdownMenuTrigger
      data-slot="select-trigger"
      data-size={size}
      className={cn(
        "flex w-fit items-center justify-between gap-2 rounded-md border border-input bg-transparent bg-clip-padding px-2.5 py-2 text-sm whitespace-nowrap shadow-xs transition-[color,box-shadow] outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 data-[size=default]:h-8 data-[size=sm]:h-7 dark:bg-input/30 dark:hover:bg-input/50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4 [&>span]:line-clamp-1",
        className,
      )}
      {...props}
    >
      {children}
      <ChevronDownIcon aria-hidden="true" className="size-4 text-muted-foreground" />
    </DropdownMenuTrigger>
  );
}

function SelectContent({
  className,
  children,
  sideOffset = 6,
  ...props
}: React.ComponentProps<typeof DropdownMenuContent>) {
  const { value, select } = useSelect();
  return (
    <DropdownMenuContent
      data-slot="select-content"
      sideOffset={sideOffset}
      className={cn("max-h-72 min-w-(--anchor-width)", className)}
      {...props}
    >
      <DropdownMenuRadioGroup value={value} onValueChange={select}>
        {children}
      </DropdownMenuRadioGroup>
    </DropdownMenuContent>
  );
}

const SelectGroup = DropdownMenuGroup;
const SelectGroupLabel = DropdownMenuLabel;

function SelectItem({
  className,
  ...props
}: React.ComponentProps<typeof DropdownMenuRadioItem>) {
  return (
    <DropdownMenuRadioItem
      data-slot="select-item"
      closeOnClick
      className={cn("py-2", className)}
      {...props}
    />
  );
}

export {
  Select,
  SelectGroup,
  SelectValue,
  SelectTrigger,
  SelectContent,
  SelectGroupLabel,
  SelectItem,
};
