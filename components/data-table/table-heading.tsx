"use client";

import React from "react";
import { ChevronDown, MoreHorizontal } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

interface MenuEntry {
  label: string;
  icon?: React.ReactNode;
  onSelect?: () => void;
  disabled?: boolean;
}

export interface TableAction extends MenuEntry {
  /** Desktop button look. The mobile menu lists every action the same way. */
  variant?: React.ComponentProps<typeof Button>["variant"];
  size?: React.ComponentProps<typeof Button>["size"];
  className?: string;
  /** Set for an action that opens a list of choices instead of running. */
  items?: MenuEntry[];
}

export interface TableHeadingProps {
  title: string;
  /** Short status text, such as a count. */
  meta?: React.ReactNode;
  /** `false` and friends are skipped, so a permission check can sit inline. */
  actions?: (TableAction | false | null | undefined)[];
}

function MenuEntries({ entries }: { entries: MenuEntry[] }) {
  return entries.map((entry) => (
    <DropdownMenuItem
      key={entry.label}
      disabled={entry.disabled}
      onClick={entry.onSelect}
    >
      {entry.icon}
      {entry.label}
    </DropdownMenuItem>
  ));
}

/**
 * A table's title and actions: a row of buttons from `sm` up, and a single
 * "more" menu beside the title on a phone.
 */
export function TableHeading({ title, meta, actions = [] }: TableHeadingProps) {
  const shown = actions.filter((action): action is TableAction => !!action);

  return (
    <div className="flex w-full items-start justify-between gap-3">
      <div className="min-w-0">
        <h2 className="text-xl font-medium tracking-tight">{title}</h2>
        {meta && <div className="mt-0.5 text-xs text-muted-foreground sm:hidden">{meta}</div>}
      </div>

      <div className="hidden flex-wrap items-center justify-end gap-2 sm:flex">
        {shown.map((action) =>
          action.items ? (
            <DropdownMenu key={action.label}>
              <DropdownMenuTrigger
                render={
                  <Button variant={action.variant} size={action.size} disabled={action.disabled}>
                    {action.icon}
                    {action.label}
                    <ChevronDown />
                  </Button>
                }
              />
              <DropdownMenuContent align="end" className="min-w-56">
                <MenuEntries entries={action.items} />
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <Button
              key={action.label}
              variant={action.variant}
              size={action.size}
              className={action.className}
              disabled={action.disabled}
              onClick={action.onSelect}
            >
              {action.icon}
              {action.label}
            </Button>
          ),
        )}
        {meta && <span className="text-xs text-muted-foreground">{meta}</span>}
      </div>

      {shown.length > 0 && (
        <div className="shrink-0 sm:hidden">
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button variant="ghost" size="icon" aria-label={`${title} actions`}>
                  <MoreHorizontal />
                </Button>
              }
            />
            <DropdownMenuContent align="end" className="min-w-56">
              {shown.map((action) =>
                action.items ? (
                  <DropdownMenuGroup key={action.label}>
                    <DropdownMenuLabel>{action.label}</DropdownMenuLabel>
                    <MenuEntries entries={action.items} />
                  </DropdownMenuGroup>
                ) : (
                  <MenuEntries key={action.label} entries={[action]} />
                ),
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      )}
    </div>
  );
}
