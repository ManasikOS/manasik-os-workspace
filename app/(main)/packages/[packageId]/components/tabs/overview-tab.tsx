"use client";

import React from "react";

import { ArrowRight, CalendarDays, Tag, UsersRound } from "lucide-react";

import type { PackageRow } from "@/lib/types/database";
import type { PackageUsageSummary } from "@/lib/data/packages/packages-repository";
import { KpiCard, KpiRow } from "@/components/data-table/kpi-card";
import { Button } from "@/components/ui/button";
import { DetailSection, Field, FieldGrid } from "@/components/shared/detail-field";
import type { PackageDetailTabId } from "../package-detail";
import { UI_ICON, UI_STACK, UI_TEXT } from "@/design-tokens";

export default function OverviewTab({
  pkg,
  usage,
  onNavigate,
}: {
  pkg: PackageRow;
  usage: PackageUsageSummary;
  onNavigate: (tab: PackageDetailTabId) => void;
}) {
  const price = usage.fromPrices
    .map((p) => `${p.currency} ${p.amount.toLocaleString("en-US")}`)
    .join(" · ");

  return (
    <div className={UI_STACK.page}>
      <KpiRow columns={3}>
        <KpiCard
          icon={<Tag className={UI_ICON.mdMuted} />}
          title="Price from"
          value={price || "—"}
          desc={
            price
              ? `Quad occupancy · across ${usage.liveGroupCount} live departure${usage.liveGroupCount === 1 ? "" : "s"}`
              : "Set on each departure group"
          }
          onSelect={() => onNavigate("groups")}
        />
        <KpiCard
          icon={<UsersRound className={UI_ICON.mdMuted} />}
          title="Departure groups"
          value={`${usage.liveGroupCount} live`}
          desc={`${usage.groupCount} total`}
          onSelect={() => onNavigate("groups")}
        />
        <KpiCard
          icon={<CalendarDays className={UI_ICON.mdMuted} />}
          title="Duration"
          value={`${pkg.days}D / ${pkg.nights}N`}
          desc={pkg.duration}
          onSelect={() => onNavigate("journey")}
        />
      </KpiRow>

      <DetailSection
        title="Commercial Identity"
        act={
          <Button variant="ghost" size="sm" onClick={() => onNavigate("pricing")}>
            Pricing policy <ArrowRight className={UI_ICON.sm} />
          </Button>
        }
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

      <DetailSection title="Overview">
        <p className={`${UI_TEXT.body} whitespace-pre-line leading-relaxed`}>
          {pkg.description || "No overview written yet."}
        </p>
      </DetailSection>
    </div>
  );
}
