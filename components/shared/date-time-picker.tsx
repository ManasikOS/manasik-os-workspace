"use client";

import { Calendar } from "@/components/ui/calendar";
import { ButtonGroup } from "@/components/ui/button-group";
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
import { cn } from "@/lib/utils";
import { format } from "date-fns";
import React, { useState } from "react";

/**
 * Shared date/date-time picker primitives used across the departure-group
 * detail dialogs (flights, accommodation, transport, readiness, documents).
 * Originally lived inside add-edit-flight-dialog.tsx — pulled out because
 * unrelated dialogs importing UI primitives from the largest, most volatile
 * feature file meant any flight-dialog edit risked breaking them.
 */

/** "2026-09-20T14:30:00.000Z" -> "2026-09-20T14:30" in the browser's local time. */
export function toLocalInputValue(iso: string | null | undefined): string {
  if (!iso) return "";
  const value = Date.parse(iso);
  if (Number.isNaN(value)) return "";
  const date = new Date(value);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours(),
  )}:${pad(date.getMinutes())}`;
}

/**
 * Calendar + time input combined into one popover. Fixes the previous
 * date-only picker that silently defaulted time to midnight — critical here
 * because layover chronology depends on minute-precise timestamps.
 */
export function DateTimePicker({
  label,
  required,
  value,
  onChange,
  placeholder = "Pick date & time",
  disabled,
  invalid,
  hour24 = false,
}: {
  label: string;
  required?: boolean;
  value: string;
  onChange: (next: string) => void;
  placeholder?: string;
  disabled?: boolean;
  invalid?: boolean;
  /** Show and type the time on the 24-hour clock, whatever the browser's locale. */
  hour24?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const dateOnly = value ? new Date(value) : undefined;
  const timeOnly = value ? value.slice(11, 16) : "";
  const display = value
    ? format(new Date(value), hour24 ? "PP · HH:mm" : "PP · p")
    : placeholder;

  const pad = (n: number) => String(n).padStart(2, "0");

  const handleDate = (d: Date | undefined) => {
    if (!d) {
      onChange("");
      return;
    }
    const t = timeOnly || "09:00";
    onChange(
      `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${t}`,
    );
  };

  const handleTime = (t: string) => {
    if (!value) {
      const today = new Date();
      onChange(
        `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}T${t || "09:00"}`,
      );
      return;
    }
    onChange(`${value.slice(0, 10)}T${t || "00:00"}`);
  };

  return (
    <InputGroup className="cursor-pointer">
      <InputGroupAddon align="block-start">
        <InputGroupText>
          {label} {required && <span className="text-destructive">*</span>}
        </InputGroupText>
      </InputGroupAddon>
      <Popover open={open} onOpenChange={disabled ? undefined : setOpen}>
        <PopoverTrigger disabled={disabled} className="w-full">
          <ButtonGroup className="w-full items-center cursor-pointer">
            <InputGroupInput
              readOnly
              disabled={disabled}
              aria-label={label}
              aria-invalid={invalid ? true : undefined}
              value={display}
              className={cn(
                "cursor-pointer tabular-nums",
                !value && "text-muted-foreground",
              )}
            />
          </ButtonGroup>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-auto p-0">
          <Calendar
            mode="single"
            selected={dateOnly}
            onSelect={handleDate}
            defaultMonth={dateOnly}
          />
          <div className="border-t p-3 flex items-center gap-2">
            <InputGroup>
              {hour24 ? (
                <Time24Input value={timeOnly} onCommit={handleTime} />
              ) : (
                <InputGroupInput
                  type="time"
                  value={timeOnly}
                  onChange={(e) => handleTime(e.target.value)}
                  className="tabular-nums"
                  step={60}
                />
              )}
            </InputGroup>
          </div>
        </PopoverContent>
      </Popover>
    </InputGroup>
  );
}

/** `HH:mm` from "14:30", "1430" or "9:05"; null when it is not a time. */
function parseTime24(text: string): string | null {
  const match = /^([01]?\d|2[0-3]):?([0-5]\d)$/.exec(text.trim());
  return match ? `${match[1].padStart(2, "0")}:${match[2]}` : null;
}

/** A typed 24-hour time: a native time input follows the browser's 12/24h setting. */
function Time24Input({
  value,
  onCommit,
}: {
  value: string;
  onCommit: (time: string) => void;
}) {
  const [draft, setDraft] = useState(value);
  const [seen, setSeen] = useState(value);
  if (value !== seen) {
    setSeen(value);
    setDraft(value);
  }

  const settle = () => {
    const time = parseTime24(draft);
    if (time && time !== value) onCommit(time);
    setDraft(time ?? value);
  };

  return (
    <InputGroupInput
      aria-label="Time, 24-hour"
      inputMode="numeric"
      placeholder="HH:mm"
      maxLength={5}
      value={draft}
      onChange={(e) => {
        const text = e.target.value;
        setDraft(text);
        // Four digits are unambiguous, so apply them without waiting for blur.
        const time = /^\d{2}:?\d{2}$/.test(text) ? parseTime24(text) : null;
        if (time) onCommit(time);
      }}
      onBlur={settle}
      onKeyDown={(e) => {
        if (e.key === "Enter") settle();
      }}
      className="tabular-nums"
    />
  );
}

export function DatePicker({
  label,
  required,
  value,
  onChange,
  placeholder = "Pick date",
  disabled,
}: {
  label: string;
  required?: boolean;
  value: string;
  onChange: (next: string) => void;
  placeholder?: string;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const dateOnly = value ? new Date(value) : undefined;
  const display = value ? format(new Date(value), "PP") : placeholder;

  const pad = (n: number) => String(n).padStart(2, "0");

  const handleDate = (d: Date | undefined) => {
    if (!d) {
      onChange("");
      return;
    }
    onChange(`${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`);
  };

  return (
    <InputGroup className="cursor-pointer">
      <InputGroupAddon align="block-start">
        <InputGroupText>
          {label} {required && <span className="text-destructive">*</span>}
        </InputGroupText>
      </InputGroupAddon>
      <Popover open={open} onOpenChange={disabled ? undefined : setOpen}>
        <PopoverTrigger disabled={disabled} className="w-full">
          <ButtonGroup className="w-full items-center cursor-pointer">
            <InputGroupInput
              readOnly
              disabled={disabled}
              value={display}
              className={
                value
                  ? "cursor-pointer"
                  : "cursor-pointer text-muted-foreground"
              }
            />
          </ButtonGroup>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-auto p-0">
          <Calendar
            mode="single"
            selected={dateOnly}
            onSelect={handleDate}
            defaultMonth={dateOnly}
          />
        </PopoverContent>
      </Popover>
    </InputGroup>
  );
}
