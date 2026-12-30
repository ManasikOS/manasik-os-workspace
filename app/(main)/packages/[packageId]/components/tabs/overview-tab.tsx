"use client";

import React from "react";

import type { PackageRow } from "@/lib/types/database";
import type { PackageUsageSummary } from "@/lib/data/packages/packages-repository";
import { DetailSection, Field, FieldGrid } from "../detail-field";
import type { PackageDetailTabId } from "../package-detail";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

export default function OverviewTab({
  pkg,
  usage,
  onNavigate,
}: {
  pkg: PackageRow;
  usage: PackageUsageSummary;
  onNavigate: (tab: PackageDetailTabId) => void;
}) {
  /** Makes a summary card work from the keyboard as well as the mouse. */
  const cardButton = (tab: PackageDetailTabId) => ({
    role: "button",
    tabIndex: 0,
    className: "gap-2 focus-visible:outline-2 focus-visible:outline-ring",
    onClick: () => onNavigate(tab),
    onKeyDown: (event: React.KeyboardEvent) => {
      if (event.key !== "Enter" && event.key !== " ") return;
      event.preventDefault();
      onNavigate(tab);
    },
  });

  return (
    <div className="flex flex-col gap-5">
      <DetailSection
        title="Commercial Identity"
      >
        <FieldGrid>
          <Field label="Journey Type" value={pkg.journey_type} />
          <Field label="Category" value={pkg.package_category} />
          <Field label="Branch" value={pkg.branch} />
          <Field label="Planned Capacity" value={pkg.default_capacity} />
          <Field label="Minimum Group Size" value={pkg.min_group_size} />
          <Field
            label="Waitlist"
            value={pkg.waitlist_enabled ? "Enabled" : "Disabled"}
          />
          <Field label="Seat Hold Expiry" value={pkg.seat_hold_expiry} />
          <Field label="Max Pilgrims" value={pkg.max_pilgrims} />
        </FieldGrid>
      </DetailSection>

      <DetailSection
        title="Overview"
      >
        <p className="text-sm text-foreground leading-relaxed whitespace-pre-line">
          {pkg.description || "No overview written yet."}
        </p>
      </DetailSection>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card {...cardButton("groups")}>
          <p className="text-xs text-muted-foreground">Price from</p>
          <p className="text-lg font-medium tabular-nums text-foreground mt-1">
            {usage.fromPrices.map((price) => `${price.currency} ${price.amount.toLocaleString("en-US")}`).join(" · ") || "—"}
          </p>
          {usage.fromPrices.length > 0 && (
            <p className="text-[10px] text-muted-foreground mt-0.5">
              Quad occupancy · across {usage.liveGroupCount} live departure
              {usage.liveGroupCount === 1 ? "" : "s"}
            </p>
          )}
        </Card>
        <Card {...cardButton("groups")}>
          <p className="text-xs text-muted-foreground">Departure groups</p>
          <p className="text-lg font-bold tabular-nums text-foreground mt-1">
            {usage.liveGroupCount} live · {usage.groupCount} total
          </p>
        </Card>
        <Card {...cardButton("journey")}>
          <p className="text-xs text-muted-foreground">Duration</p>
          <p className="text-lg font-bold tabular-nums text-foreground mt-1">
            {pkg.duration}
          </p>
        </Card>
      </div>

      <div className="flex justify-end">
        <Button variant="link" size="sm" onClick={() => onNavigate("pricing")}>
          Review full pricing details →
        </Button>
      </div>
    </div>
  );
}
