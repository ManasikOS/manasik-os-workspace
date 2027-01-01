"use client";

import { useTranslations } from "next-intl";
import { AlertTriangle } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover";
import { UI_ICON } from "@/design-tokens";
import { TONE_CLASS, TONE_TEXT } from "@/lib/ui/tone";
import { cn } from "@/lib/utils";
import type { AiReviewIssue } from "@/lib/types/departure-groups";

/** The warning count on an AI-reviewed file. Click it to read each finding. */
const AiIssuesPopover = ({
  title,
  issues,
}: {
  title: string;
  issues: AiReviewIssue[];
}) => {
  const td = useTranslations("detail");
  const label = td("warnings", { count: issues.length });

  return (
    <Popover>
      <PopoverTrigger
        render={
          <Button
            variant="ghost"
            size="xs"
            className={cn(TONE_CLASS.warning, "cursor-pointer")}
            title={td("viewLabel", { label })}
            aria-label={td("viewLabel", { label })}
          />
        }
        onClick={(event) => event.stopPropagation()}
      >
        <AlertTriangle className={UI_ICON.xs} /> {issues.length}
      </PopoverTrigger>
      <PopoverContent
        align="end"
        className="w-80 max-h-80 overflow-y-auto"
        onClick={(event) => event.stopPropagation()}
      >
        <PopoverTitle>{title}</PopoverTitle>
        <ul className="flex flex-col gap-4">
          {issues.map((issue, index) => (
            <li key={`${issue.code}-${index}`} className="flex gap-2">
              <AlertTriangle
                className={cn(
                  "mt-0.5 size-3.5 shrink-0",
                  issue.severity === "CRITICAL"
                    ? "text-destructive"
                    : TONE_TEXT.warning,
                )}
              />
              <span>{issue.message}</span>
            </li>
          ))}
        </ul>
      </PopoverContent>
    </Popover>
  );
};

export default AiIssuesPopover;
