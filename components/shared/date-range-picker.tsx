"use client";

import { differenceInCalendarDays, format, isSameDay, parseISO, type Locale } from "date-fns";
import { ar as dateArabic } from "date-fns/locale";
import { ArrowRight, CalendarDays } from "lucide-react";
import { useLocale } from "next-intl";
import { useState, type PointerEvent } from "react";
import { ar as calendarArabic } from "react-day-picker/locale";

import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { InputGroup, InputGroupAddon, InputGroupText } from "@/components/ui/input-group";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { UI_TEXT } from "@/design-tokens";
import { useIsMobile } from "@/hooks/use-mobile";
import { useDataLabel } from "@/lib/i18n/use-data-label";
import { cn } from "@/lib/utils";

interface Range {
  from: Date;
  to: Date;
}

interface Drag {
  /** The day under the pointer when it went down. */
  pressed: Date;
  /** The end of the range that stays put while the other follows the pointer. */
  anchor: Date;
  current: Date;
  moved: boolean;
}

const ordered = (a: Date, b: Date): Range => (a <= b ? { from: a, to: b } : { from: b, to: a });

/** A tap moves whichever end of the range is closer to the tapped day. */
function moveNearestEnd(range: Range, day: Date): Range {
  const toStart = Math.abs(differenceInCalendarDays(day, range.from));
  const toEnd = Math.abs(differenceInCalendarDays(day, range.to));
  return day < range.from || toStart < toEnd ? { from: day, to: range.to } : { from: range.from, to: day };
}

/** The calendar day under the pointer, read from the cell's ISO date. */
function dayAt(x: number, y: number): Date | null {
  const iso = document.elementFromPoint(x, y)?.closest<HTMLElement>("td[data-day]")?.dataset.day;
  return iso ? parseISO(iso) : null;
}

interface DateRangePickerProps {
  /** The visible name of the combined field. */
  label: string;
  startLabel: string;
  endLabel: string;
  start: Date;
  end: Date;
  onChange: (start: Date, end: Date) => void;
  required?: boolean;
  /** The trip length shown under the calendar. */
  summary?: (days: number, nights: number) => string;
  /** The trip length shown beside the dates in the closed field. */
  shortSummary?: (days: number, nights: number) => string;
  className?: string;
}

/**
 * A start and end date in one compact field that opens a shared calendar. The
 * range works like a slider: drag either end, or drag across the days to draw a
 * new one. A tap moves the nearer end. Nothing switches or closes by itself.
 */
export function DateRangePicker({
  label,
  startLabel,
  endLabel,
  start,
  end,
  onChange,
  required,
  summary,
  shortSummary,
  className,
}: DateRangePickerProps) {
  const say = useDataLabel();
  const isArabic = useLocale().startsWith("ar");
  const dateLocale: Locale | undefined = isArabic ? dateArabic : undefined;
  const months = useIsMobile() ? 1 : 2;

  const [open, setOpen] = useState(false);
  const [month, setMonth] = useState(start);
  const [drag, setDrag] = useState<Drag>();

  const shown: Range = drag?.moved ? ordered(drag.anchor, drag.current) : { from: start, to: end };
  const days = differenceInCalendarDays(shown.to, shown.from) + 1;
  const savedDays = differenceInCalendarDays(end, start) + 1;

  const commit = ({ from, to }: Range) => onChange(from, to);

  const startDrag = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    const day = dayAt(event.clientX, event.clientY);
    if (!day) return;
    // Stops the drag selecting text, and keeps events coming if it leaves the grid.
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    const anchor = isSameDay(day, start) ? end : isSameDay(day, end) ? start : day;
    setDrag({ pressed: day, anchor, current: day, moved: false });
  };

  const moveDrag = (event: PointerEvent<HTMLDivElement>) => {
    if (!drag) return;
    const day = dayAt(event.clientX, event.clientY);
    if (day && !isSameDay(day, drag.current)) setDrag({ ...drag, current: day, moved: true });
  };

  const endDrag = () => {
    if (!drag) return;
    commit(drag.moved ? ordered(drag.anchor, drag.current) : moveNearestEnd({ from: start, to: end }, drag.pressed));
    setDrag(undefined);
  };

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        // Every opening shows the departure month.
        if (next) {
          setMonth(start);
          setDrag(undefined);
        }
        setOpen(next);
      }}
    >
      <InputGroup className={className}>
        <InputGroupAddon align="block-start">
          <InputGroupText>
            {label}
            {required && <span className="text-destructive"> *</span>}
          </InputGroupText>
        </InputGroupAddon>
        <PopoverTrigger
          // The group draws its focus ring from this slot.
          data-slot="input-group-control"
          className="flex w-full cursor-pointer flex-wrap items-center gap-x-2 gap-y-1 rounded-sm border border-gray-200/30 bg-card/70 px-2 py-3 text-start text-sm outline-none transition-colors hover:bg-muted/60 dark:border-card/40 dark:bg-gray-100/3"
        >
          <CalendarDays className="size-4 shrink-0 text-muted-foreground" aria-hidden />
          <span className="sr-only">{startLabel}</span>
          <span className="tabular-nums">{format(start, "d MMM yyyy", { locale: dateLocale })}</span>
          <ArrowRight className="size-3.5 shrink-0 text-muted-foreground rtl:rotate-180" aria-hidden />
          <span className="sr-only">{endLabel}</span>
          <span className="tabular-nums">{format(end, "d MMM yyyy", { locale: dateLocale })}</span>
          {shortSummary && savedDays > 0 ? (
            <span className="text-muted-foreground tabular-nums">· {shortSummary(savedDays, savedDays - 1)}</span>
          ) : null}
        </PopoverTrigger>
      </InputGroup>

      <PopoverContent
        align="start"
        className={cn(
          "max-h-(--available-height) max-w-[calc(100vw-2rem)] gap-0 overflow-y-auto p-0",
          months === 1 ? "w-80" : "w-148",
        )}
      >
        <div className="grid grid-cols-2 gap-1 border-b border-border/50 p-2">
          {[
            { label: startLabel, date: shown.from },
            { label: endLabel, date: shown.to },
          ].map((field) => (
            <div key={field.label} className="px-3 py-2">
              <span className={cn(UI_TEXT.caption, "block")}>{field.label}</span>
              <span className="block text-sm font-medium tabular-nums">
                {format(field.date, "EEE, d MMM yyyy", { locale: dateLocale })}
              </span>
            </div>
          ))}
        </div>

        <div
          // Without this a finger drag scrolls the popover instead of sliding the range.
          className={cn("touch-none select-none", drag && "**:cursor-grabbing!")}
          onPointerDown={startDrag}
          onPointerMove={moveDrag}
          onPointerUp={endDrag}
          onPointerCancel={() => setDrag(undefined)}
        >
          <Calendar
            mode="range"
            numberOfMonths={months}
            month={month}
            onMonthChange={setMonth}
            locale={isArabic ? calendarArabic : undefined}
            selected={shown}
            // Keeps the selection controlled.
            onSelect={() => {}}
            // Pointers are handled above; this is Enter or Space on a focused day.
            onDayClick={(day, _modifiers, event) => {
              if (event.detail === 0) commit(moveNearestEnd({ from: start, to: end }, day));
            }}
            className="w-full bg-transparent p-3 [--cell-size:--spacing(9)] [&_[data-range-end=true]]:cursor-grab [&_[data-range-middle=true]]:bg-primary/10 [&_[data-range-start=true]]:cursor-grab [&_button[data-day]]:aspect-auto [&_button[data-day]]:h-(--cell-size)"
            classNames={{
              root: "w-full",
              day: "group/day relative h-(--cell-size) w-full p-0 text-center select-none",
              range_start: "rounded-s-(--cell-radius) bg-primary/10",
              range_end: "rounded-e-(--cell-radius) bg-primary/10",
            }}
          />
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-border/50 px-4 py-2.5">
          <span className={cn(UI_TEXT.meta, "tabular-nums")} aria-live="polite">
            {days > 0 ? summary?.(days, days - 1) : null}
          </span>
          <Button type="button" size="sm" onClick={() => setOpen(false)}>
            {say("Done")}
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
