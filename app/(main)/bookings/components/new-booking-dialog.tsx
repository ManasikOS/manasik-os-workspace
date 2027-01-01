"use client";

import { useLocale } from "next-intl";
import { useTranslations } from "next-intl";
import { useDataLabel } from "@/lib/i18n/use-data-label";
import { useMemo, useState } from "react";

import { useProgressRouter as useRouter } from "@/hooks/use-progress-router";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import SearchInput from "@/components/ui/search-input";
import { UI_STACK, UI_TEXT } from "@/design-tokens";
import type { GroupPickerOption } from "@/lib/data/operations/bookings-repository";

import { formatDate } from "@/app/(main)/departure-groups/utils";

/**
 * Picks which departure group a new booking belongs to, then hands off to the
 * Add Booking sheet on that group's screen: a booking is only meaningful inside
 * one group's manifest and pricing snapshot, so there is no group-less form.
 */
export default function NewBookingDialog({
  open,
  onOpenChange,
  groupOptions,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  groupOptions: GroupPickerOption[];
}) {
  const locale = useLocale();
  const td = useTranslations("bookings");
  const say = useDataLabel();
  const router = useRouter();
  const [groupSearch, setGroupSearch] = useState("");

  const filteredGroups = useMemo(() => {
    const needle = groupSearch.trim().toLowerCase();
    if (!needle) return groupOptions;
    return groupOptions.filter((g) =>
      [g.groupName, g.groupCode].join(" ").toLowerCase().includes(needle),
    );
  }, [groupOptions, groupSearch]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{say("New Booking")}</DialogTitle>
          <DialogDescription>{say("Pick the departure group this booking belongs to.")}</DialogDescription>
        </DialogHeader>
        <SearchInput value={groupSearch} onChange={setGroupSearch} placeholder={say("Search groups…")} />
        <div className={`${UI_STACK.xs} max-h-80 overflow-y-auto no-scrollbar`}>
          {filteredGroups.length === 0 ? (
            <p className={`${UI_TEXT.bodyMuted} py-8 text-center`}>{say("No open departure groups match.")}</p>
          ) : (
            filteredGroups.map((g) => (
              <button
                key={g.id}
                type="button"
                className="flex items-center justify-between gap-3 rounded-md px-3 py-2.5 text-left transition-colors hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                onClick={() => router.push(`/departure-groups/${g.id}?tab=pilgrims&add=1`)}
              >
                <div className="min-w-0">
                  <p className={`${UI_TEXT.body} truncate`}>{g.groupName}</p>
                  <p className={`${UI_TEXT.caption} tabular-nums`}>
                    {g.groupCode} · {td("departs", { date: formatDate(g.departureDate, locale) })}
                  </p>
                </div>
                <Badge variant="secondary">{say(g.groupStatus)}</Badge>
              </button>
            ))
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
