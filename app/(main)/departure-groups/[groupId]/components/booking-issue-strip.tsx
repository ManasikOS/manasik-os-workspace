"use client";

import { useDataLabel } from "@/lib/i18n/use-data-label";
import Link from "next/link";
import { useEffect, useRef } from "react";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { UI_ROW, UI_TEXT } from "@/design-tokens";
import { TONE_STAT_CARD } from "@/lib/ui/tone";
import { cn } from "@/lib/utils";

/**
 * What the operator followed a blocker here to deal with, or that it has since
 * been resolved, above the records concerned. The heading takes focus on arrival, so keyboard and screen
 * reader users start at the issue rather than at the top of the page.
 */
export default function BookingIssueStrip({
  issue,
  affected,
  showAllBookings = false,
}: {
  issue: string;
  /** e.g. "1 booking affected". Absent when the issue names no records. */
  affected?: string;
  showAllBookings?: boolean;
}) {
  const say = useDataLabel();
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    heading.current?.focus();
  }, [issue]);

  return (
    <Card
      variant="md-shadow"
      className={cn(
        "flex-row flex-wrap items-center justify-between gap-2 rounded-md border px-4 py-2",
        TONE_STAT_CARD.info,
      )}
    >
      <h2
        ref={heading}
        tabIndex={-1}
        className={`${UI_TEXT.bodyStrong} rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring`}
      >
        {issue}
        {affected && ` · ${affected}`}
      </h2>
      <div className={UI_ROW.actions}>
        {showAllBookings && (
          <Button
            variant="outline"
            size="sm"
            nativeButton={false}
            render={<Link href="?tab=pilgrims" />}
          >
            {say("Show all bookings")}
          </Button>
        )}
        <Button
          variant="ghost"
          size="sm"
          nativeButton={false}
          render={<Link href="/departure-groups?view=needs-attention" />}
        >
          {say("Back to Needs attention")}
        </Button>
      </div>
    </Card>
  );
}
