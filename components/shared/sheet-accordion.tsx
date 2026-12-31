"use client";

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { TONE_TEXT } from "@/lib/ui/tone";
import { cn } from "@/lib/utils";
import type { ReactNode } from "react";

/**
 * The sections of a long sheet form: any number can be open at once, and each
 * header says what its section holds. Place it in the sheet's scrolling body,
 * with no side padding of its own — the sections pad themselves to `px-5`.
 *
 * ```tsx
 * <SheetAccordion value={openSections} onValueChange={setOpenSections}>
 *   <SheetAccordionSection value="journey" title="Journey" summary="No pickup time">
 *     …fields
 *   </SheetAccordionSection>
 * </SheetAccordion>
 * ```
 */
export function SheetAccordion<Value extends string>({
  value,
  onValueChange,
  children,
}: {
  /** The open sections. */
  value: Value[];
  onValueChange: (next: Value[]) => void;
  children: ReactNode;
}) {
  return (
    <Accordion
      multiple
      value={value}
      onValueChange={(next) => onValueChange(next as Value[])}
    >
      {children}
    </Accordion>
  );
}

export function SheetAccordionSection({
  value,
  title,
  summary = [],
  warning = false,
  children,
}: {
  value: string;
  title: string;
  /** What the section holds, shown under the title; one line each. */
  summary?: string | string[];
  /** Colours the summary as a warning. */
  warning?: boolean;
  children: ReactNode;
}) {
  return (
    <AccordionItem value={value}>
      <AccordionTrigger className="items-center gap-3 rounded-none px-5 py-3 hover:no-underline focus-visible:ring-inset">
        <span className="flex min-w-0 flex-col gap-0.5">
          <span className="text-[15px] font-medium">{title}</span>
          {[summary].flat().map((line, index) => (
            <span
              key={index}
              className={cn(
                "truncate text-xs font-normal tabular-nums",
                warning ? TONE_TEXT.warning : "text-muted-foreground",
              )}
            >
              {line}
            </span>
          ))}
        </span>
      </AccordionTrigger>
      {/* Kept mounted so a field can be focused as soon as its section opens. */}
      <AccordionContent keepMounted className="flex flex-col gap-3 px-5 pt-1 pb-5">
        {children}
      </AccordionContent>
    </AccordionItem>
  );
}
