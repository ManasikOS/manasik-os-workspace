"use client";

import { useTranslations } from "next-intl";
import { useDataLabel } from "@/lib/i18n/use-data-label";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { toast } from "@/components/ui/toast";
import {
  ArchiveRestore,
  CalendarDays,
  Eye,
  Loader2,
  PackageOpen,
} from "lucide-react";
import { useProgressRouter as useRouter } from "@/hooks/use-progress-router";
import React, { useState, useTransition } from "react";

import { restoreDepartureGroupAction } from "../actions";
import type { DepartureGroupListItem } from "../types";
import { GroupStatusBadge, JourneyTypeBadge } from "./status-badges";
import { formatShortDate } from "../utils";
import { UI_ICON, UI_STACK, UI_TEXT } from "@/design-tokens";

interface ArchivedGroupsSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  groups: DepartureGroupListItem[];
  /** Restore is an Admin-only write; other roles get a read-only list. */
  canRestore: boolean;
}

/**
 * A read view of filed-away groups with a one-click Restore. Kept in a Sheet
 * rather than a separate route so the archive stays one click from the list and
 * a restore refreshes the list underneath it.
 */
const ArchivedGroupsSheet = ({
  open,
  onOpenChange,
  groups,
  canRestore,
}: ArchivedGroupsSheetProps) => {
  const say = useDataLabel();
  const t = useTranslations("groups");
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [restoringId, setRestoringId] = useState<string | null>(null);

  const restore = (group: DepartureGroupListItem) => {
    setRestoringId(group.id);
    startTransition(async () => {
      const result = await restoreDepartureGroupAction(group.id);
      setRestoringId(null);

      if (!result.ok) {
        toast.add({
          title: say("Could not restore group"),
          description: result.error,
        });
        return;
      }

      toast.add({
        title: say("Group restored"),
        description: t("restored", { name: result.groupName }),
      });
      // The list underneath re-reads from the store; if that empties the
      // archive, close the sheet.
      if (groups.length <= 1) onOpenChange(false);
    });
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="data-[side=right]:sm:max-w-md w-full p-0 gap-0"
      >
        <SheetHeader>
          <SheetTitle>{say("Archived Groups")}</SheetTitle>
          <SheetDescription className="mt-1">
            {say("Completed or cancelled groups that have been filed away. They stay readable and can be restored to the active list.")}
          </SheetDescription>
        </SheetHeader>

        <div className="flex-1 overflow-y-auto custom-scroll px-4 py-4">
          {groups.length === 0 ? (
            <div className={`${UI_STACK.sm} items-center justify-center py-16 text-center`}>
              <PackageOpen className="size-6 text-muted-foreground/60" />
              <p className={UI_TEXT.bodyStrong}>
                {say("No archived groups")}
              </p>
              <p className={`${UI_TEXT.meta} max-w-xs`}>
                {say("Archiving a group from the list or its control center moves it here.")}
              </p>
            </div>
          ) : (
            <div className={UI_STACK.sm}>
              {groups.map((group) => (
                <div
                  key={group.id}
                  className="rounded-md border border-border/50 bg-card/50 px-3 py-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className={`${UI_TEXT.bodyStrong} truncate`}>
                        {group.groupName}
                      </p>
                      <div className="flex flex-wrap items-center gap-2 mt-1.5">
                        <Badge
                          variant="outline"
                          className={`${UI_TEXT.micro} tabular-nums`}
                        >
                          {group.groupCode}
                        </Badge>
                        <JourneyTypeBadge value={group.journeyType} />
                        <GroupStatusBadge value={group.groupStatus} />
                      </div>
                      <p className="text-xs text-muted-foreground mt-1.5 flex items-center gap-1.5">
                        <CalendarDays className={UI_ICON.xs} />
                        {formatShortDate(group.departureDate)} –{" "}
                        {formatShortDate(group.returnDate)}{" "}{say("· From")}{" "}
                        {group.packageTemplateName}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-2 mt-3">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() =>
                        router.push(`/departure-groups/${group.id}`)
                      }
                    >
                      <Eye />{" "}{say("Open")}
                    </Button>
                    {canRestore && (
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={isPending && restoringId === group.id}
                        onClick={() => restore(group)}
                      >
                        {isPending && restoringId === group.id ? (
                          <Loader2 className="animate-spin" />
                        ) : (
                          <ArchiveRestore />
                        )}
                        {say("Restore")}
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
};

export default ArchivedGroupsSheet;
