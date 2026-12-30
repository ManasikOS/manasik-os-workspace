"use client";

import { useId, type AriaAttributes } from "react";
import { CheckIcon, ChevronDownIcon } from "lucide-react";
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
  InputGroupText,
} from "@/components/ui/input-group";

export function SelectDropdown({
  value,
  onChange,
  options,
  placeholder,
  disabled,
  id,
  label,
  "aria-labelledby": labelledBy,
  ...aria
}: AriaAttributes & {
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
  placeholder?: string;
  disabled?: boolean;
  id?: string;
  label?: string;
}) {
  const labelId = useId();
  const valueId = useId();
  const triggerLabel = labelledBy ?? (label ? labelId : undefined);
  const selectedLabel = options.find((option) => option.value === value)?.label;
  const dropdown = (
    <DropdownMenu>
      <DropdownMenuTrigger
        {...aria}
        id={id}
        type="button"
        disabled={disabled}
        aria-labelledby={
          triggerLabel ? `${triggerLabel} ${valueId}` : undefined
        }
        render={
          <Button
            variant="outline"
            className="min-h-10 w-full min-w-0 justify-between gap-2 font-normal"
          />
        }
      >
        <span id={valueId} className="truncate">
          {selectedLabel ?? placeholder}
        </span>
        <ChevronDownIcon aria-hidden="true" className="text-muted-foreground" />
      </DropdownMenuTrigger>
      <DropdownMenuContent className="min-w-(--anchor-width) max-w-(--available-width) bg-popover">
        {options.map((option) => {
          const isSelected = option.value === value;
          return (
            <DropdownMenuItem
              key={option.value}
              aria-current={isSelected ? "true" : undefined}
              className="pr-8"
              onClick={() => {
                if (!isSelected) onChange(option.value);
              }}
            >
              {option.label}
              {isSelected && <CheckIcon aria-hidden="true" className="absolute right-2 size-4" />}
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );

  return label ? (
    <InputGroup>
      <InputGroupAddon align="block-start">
        <InputGroupText id={labelId}>{label}</InputGroupText>
      </InputGroupAddon>
      {dropdown}
    </InputGroup>
  ) : (
    dropdown
  );
}
