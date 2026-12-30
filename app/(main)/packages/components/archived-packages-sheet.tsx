"use client";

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
import { Loader2, PackageOpen } from "lucide-react";
import { useProgressRouter as useRouter } from "@/hooks/use-progress-router";
import React, { startTransition, useEffect, useRef, useState } from "react";

import type { PackageListItem } from "@/lib/types/packages";
import { restorePackageAction } from "../actions";
import { JourneyTypeBadge, PackageStatusBadge } from "./package-status-badges";
import { Card } from "@/components/ui/card";

interface ArchivedPackagesSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  packages: PackageListItem[];
  canRestore: boolean;
}

/**
 * Read view of archived packages with a one-click Restore, mirroring
 * `departure-groups/components/archived-groups-sheet.tsx`.
 */
const ArchivedPackagesSheet = ({
  open,
  onOpenChange,
  packages,
  canRestore,
}: ArchivedPackagesSheetProps) => {
  const router = useRouter();
  // Several restores can run at once, each with its own spinner.
  const inFlight = useRef(new Set<string>());
  const [restoring, setRestoring] = useState<ReadonlySet<string>>(new Set());
  const latestPackages = useRef(packages);
  useEffect(() => {
    latestPackages.current = packages;
  }, [packages]);

  const restore = (pkg: PackageListItem) => {
    if (inFlight.current.has(pkg.id)) return;
    inFlight.current.add(pkg.id);
    setRestoring(new Set(inFlight.current));
    startTransition(async () => {
      try {
        const result = await restorePackageAction(pkg.id);
        if (!result.ok) {
          toast.add({ title: "Could not restore package", description: result.error });
          if (result.code === "STALE") router.refresh();
          return;
        }

        toast.add({
          title: "Package restored",
          description: `${pkg.title} is back on the active list with the status it had before it was archived.`,
        });
        if (latestPackages.current.every((p) => p.id === pkg.id)) onOpenChange(false);
      } catch {
        toast.add({ title: "Could not restore package", description: "Something went wrong. Try again." });
      } finally {
        inFlight.current.delete(pkg.id);
        setRestoring(new Set(inFlight.current));
      }
    });
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="data-[side=right]:sm:max-w-md w-full p-0 gap-0"
      >
        <SheetHeader>
          <SheetTitle>Archived Packages</SheetTitle>
          <SheetDescription className="mt-1">
            Retired package templates that have been filed away. They stay
            readable and can be restored to the active catalogue with the
            status they had before they were archived.
          </SheetDescription>
        </SheetHeader>

        <div className="flex-1 overflow-y-auto custom-scroll px-4 py-4">
          {packages.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 py-16 text-center">
              <PackageOpen className="size-6 text-muted-foreground/60" />
              <p className="text-sm font-medium text-foreground">
                No archived packages
              </p>
              <p className="text-xs text-muted-foreground max-w-xs">
                Archiving a package from the list moves it here.
              </p>
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              {packages.map((pkg) => (
                <Card
                  key={pkg.id}
                  variant="md-shadow"
                  className="gap-0 px-3 py-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-foreground truncate">
                      {pkg.title}
                    </p>
                    <div className="flex flex-wrap items-center gap-2 mt-1.5">
                      <Badge
                        variant="outline"
                        className="text-[10px] tabular-nums text-muted-foreground"
                      >
                        {pkg.code}
                      </Badge>
                      <JourneyTypeBadge value={pkg.journeyType} />
                      <PackageStatusBadge value={pkg.status} />
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-2 mt-3">
                    <Button
                      variant="ghost"
                      onClick={() => router.push(`/packages/${pkg.id}`)}
                    >
                      Open
                    </Button>
                    {canRestore && (
                      <Button
                        variant="secondary"
                        disabled={restoring.has(pkg.id)}
                        onClick={() => restore(pkg)}
                      >
                        {restoring.has(pkg.id) && (
                          <Loader2 className="animate-spin" />
                        )}
                        Restore
                      </Button>
                    )}
                  </div>
                </Card>
              ))}
            </div>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
};

export default ArchivedPackagesSheet;
