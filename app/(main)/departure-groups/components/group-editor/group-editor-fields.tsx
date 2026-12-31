"use client";

import { format } from "date-fns";

import { Calendar } from "@/components/ui/calendar";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
} from "@/components/ui/input-group";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";

export { Field, SelectMenu } from "@/components/shared/form-field";

/** A date shown as text that opens a calendar. */
export function DateField({
  label,
  required,
  value,
  onSelect,
  disabledBefore,
}: {
  label: string;
  required?: boolean;
  value: Date;
  onSelect: (date: Date) => void;
  disabledBefore?: Date;
}) {
  return (
    <Popover>
      <PopoverTrigger>
        <InputGroup>
          <InputGroupAddon align="block-start">
            <InputGroupText>
              {label}
              {required && <span className="text-destructive"> *</span>}
            </InputGroupText>
          </InputGroupAddon>
          <InputGroupInput
            readOnly
            className="cursor-pointer"
            value={format(value, "PPP")}
          />
        </InputGroup>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0" align="start">
        <Calendar
          mode="single"
          selected={value}
          onSelect={(date) => {
            if (date) onSelect(date);
          }}
          defaultMonth={value}
          disabled={disabledBefore ? { before: disabledBefore } : undefined}
        />
      </PopoverContent>
    </Popover>
  );
}
