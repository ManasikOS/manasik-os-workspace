"use client";

import PageHeader from "@/components/shared/page-header";
import {
  Tabs,
  TabsList,
  TabsTrigger,
} from "@/components/animate-ui/components/animate/tabs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { PackageCapabilities } from "@/lib/access/packages-access";
import type { PackageRow } from "@/lib/types/database";
import {
  Calendar,
  Clock,
  MoreVertical,
  Plus,
  Star,
  Users,
} from "lucide-react";
import { useProgressRouter as useRouter } from "@/hooks/use-progress-router";
import React, { useState } from "react";

import {
  JourneyTypeBadge,
  PackageStatusBadge,
  VisibilityBadge,
} from "../../components/package-status-badges";
import PackageLifecycleDialogs from "../../components/package-lifecycle-dialogs";
import {
  DROPDOWN_MENU_SLOTS,
  PackagesActionMenuItems,
} from "../../components/packages-action-menu-items";
import { formatDate } from "@/app/(main)/departure-groups/utils";
import { usePackageLifecycle } from "../../use-package-lifecycle";
import type {
  DepartureGroupUsingPackage,
  PackageUsageSummary,
} from "@/lib/data/packages/packages-repository";
import type { PackageActivityLog } from "@/lib/types/packages";
import type { PackageChangeRequest } from "@/lib/data/packages/packages-repository";
import PackageChangeRequestsPanel from "../../components/package-change-requests-panel";
import ActivityTab from "./tabs/activity-tab";
import GroupDefaultsTab from "./tabs/group-defaults-tab";
import GroupsTab from "./tabs/groups-tab";
import JourneyTab from "./tabs/journey-tab";
import OverviewTab from "./tabs/overview-tab";
import PricingTab from "./tabs/pricing-tab";
import RequirementsTab from "./tabs/requirements-tab";
import ServicesTab from "./tabs/services-tab";
import { UI_ICON, UI_ROW, UI_TEXT } from "@/design-tokens";

export type PackageDetailTabId =
  | "overview"
  | "pricing"
  | "journey"
  | "services"
  | "requirements"
  | "group-defaults"
  | "groups"
  | "activity";

const TABS: { id: PackageDetailTabId; label: string }[] = [
  { id: "overview", label: "Overview" },
  { id: "pricing", label: "Pricing Policy" },
  // Flight routing moved to Departure Group creation — this tab is the
  // reusable journey template only, never flights. See
  // docs/modules/packages-production-readiness-plan.md, finding E8.
  { id: "journey", label: "Journey" },
  { id: "services", label: "Services & Accommodation" },
  { id: "requirements", label: "Traveller Requirements" },
  { id: "group-defaults", label: "Group Defaults" },
  { id: "groups", label: "Departure Groups" },
  { id: "activity", label: "Activity" },
];

interface PackageDetailProps {
  pkg: PackageRow;
  usage: PackageUsageSummary;
  groups: DepartureGroupUsingPackage[];
  activity: PackageActivityLog[];
  /** Changes to payment/contract/booking terms waiting for an administrator's approval. */
  pendingChanges: PackageChangeRequest[];
  /** Past reviewed changes (decided, applied, withdrawn or expired), newest first, for the Activity tab. */
  changeHistory: PackageChangeRequest[];
  currentUserId: string | null;
  /**
   * Resolved server-side (`[packageId]/page.tsx`) via
   * `loadDynamicCapabilities` — see `PackagesList`'s identical `can` prop
   * comment and docs/modules/packages-production-readiness-plan.md, finding A4.
   */
  can: PackageCapabilities;
  initialTab: PackageDetailTabId;
}

/**
 * Read-only package detail — the module's missing "just let me look at it"
 * screen. Same shell as the Departure Group detail: tabs drive `?tab=`, and
 * only the active tab is mounted.
 *
 * Every lifecycle action (publish, unpublish, reopen, feature, archive,
 * restore, delete) goes through `usePackageLifecycle()`, the same hook the
 * list uses — this menu previously had none of Archive, Restore or Delete
 * at all (finding E5). Edit navigates to the full-page editor at
 * `/packages/[id]/edit` (TASK-044).
 */
const PackageDetail = ({
  pkg,
  usage,
  groups,
  activity,
  pendingChanges,
  changeHistory,
  currentUserId,
  can,
  initialTab,
}: PackageDetailProps) => {
  const router = useRouter();
  const lifecycle = usePackageLifecycle();
  const [tab, setTab] = useState<PackageDetailTabId>(initialTab);

  const lifecycleTarget = {
    id: pkg.id,
    title: pkg.title || "Untitled package",
    code: pkg.internal_code,
    status: pkg.status,
    featured: pkg.featured,
    archived: pkg.status === "Archived",
    groupCount: usage.groupCount,
    liveGroupCount: usage.liveGroupCount,
  };

  const goToTab = (next: PackageDetailTabId) => {
    setTab(next);
    // A shallow history update, not `router.replace()` — only the `?tab=`
    // query is changing, not which package this page shows, so a real
    // Next.js navigation would re-run this page's server component and
    // refetch the package purely to update a bookmarkable URL, on every
    // single tab click. Same reasoning as the wizard's step-in-URL fix —
    // see docs/modules/packages-production-readiness-plan.md, finding E1.
    window.history.replaceState(null, "", `/packages/${pkg.id}?tab=${next}`);
  };

  const renderTab = () => {
    switch (tab) {
      case "overview":
        return <OverviewTab pkg={pkg} usage={usage} onNavigate={goToTab} />;
      case "pricing":
        return <PricingTab pkg={pkg} />;
      case "journey":
        return <JourneyTab pkg={pkg} />;
      case "services":
        return <ServicesTab pkg={pkg} />;
      case "requirements":
        return <RequirementsTab pkg={pkg} />;
      case "group-defaults":
        return <GroupDefaultsTab pkg={pkg} />;
      case "groups":
        return <GroupsTab groups={groups} />;
      case "activity":
        return (
          <ActivityTab activity={activity} changeHistory={changeHistory} />
        );
      default:
        return null;
    }
  };

  return (
    <div className="mx-auto flex w-full flex-col gap-8 pb-10">
      <PackageLifecycleDialogs
        lifecycle={lifecycle}
        onDeleted={() => router.push("/packages")}
      />

      <div>
        <PageHeader
          subTitle={`${pkg.internal_code} · Package template`}
          title={pkg.title || "Untitled package"}
          breadcrumb={[
            { title: "Home", link: "/dashboard" },
            { title: "Packages", link: "/packages" },
            { title: pkg.title || "Package", link: `/packages/${pkg.id}` },
          ]}
          action={
            <div className="flex items-center gap-3">
              {can.createGroupFromPackage && pkg.status === "Open for Sale" && (
                <Button
                                  onClick={() =>
                    router.push(`/departure-groups/new?template=${pkg.id}`)
                  }
                >
                  <Plus /> Create Departure Group
                </Button>
              )}
              <DropdownMenu>
                <DropdownMenuTrigger
                  render={
                    <Button
                      variant="outline_without_border"
                      size="icon"
                      aria-label="More actions"
                    >
                      <MoreVertical />
                    </Button>
                  }
                />
                <DropdownMenuContent align="end">
                  <PackagesActionMenuItems
                    detail
                    pkg={lifecycleTarget}
                    can={can}
                    actions={{
                      ...lifecycle.actions,
                      onEdit: () => router.push(`/packages/${pkg.id}/edit`),
                    }}
                    slots={DROPDOWN_MENU_SLOTS}
                  />
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          }
        />

        {/* Identity strip: status language plus the live counts. */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-4">
          <div className={UI_ROW.actions}>
            <JourneyTypeBadge value={pkg.journey_type} />
            <PackageStatusBadge value={pkg.status} />
            <VisibilityBadge value={pkg.visibility} />
            {pkg.featured && (
              <Badge className="border-none bg-primary/10 text-xs font-medium text-primary">
                <Star className={`${UI_ICON.xs} fill-current`} />
                Featured
              </Badge>
            )}
          </div>

          <div className={`${UI_TEXT.bodyMuted} flex flex-wrap items-center gap-x-5 gap-y-1`}>
            <span className={UI_ROW.icon}>
              <Clock className={UI_ICON.sm} /> {pkg.duration}
            </span>
            <span className={UI_ROW.icon}>
              <Users className={UI_ICON.sm} />
              <span className="tabular-nums">
                {usage.liveGroupCount} live group
                {usage.liveGroupCount === 1 ? "" : "s"} · {usage.seatsBooked}/
                {usage.seatsCapacity} seats
              </span>
            </span>
            {pkg.published_at && (
              <span className={UI_ROW.icon}>
                <Calendar className={UI_ICON.sm} /> Published{" "}
                {formatDate(pkg.published_at)}
              </span>
            )}
          </div>
        </div>
      </div>

      <PackageChangeRequestsPanel
        requests={pendingChanges}
        can={can}
        currentUserId={currentUserId}
      />

      <div>
        <Tabs
          value={tab}
          onValueChange={(next) => goToTab(next as PackageDetailTabId)}
        >
          <TabsList mdShadow className="w-full">
            {TABS.map((entry) => (
              <TabsTrigger key={entry.id} value={entry.id}>
                {entry.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>

        {/* Only the active tab is mounted. */}
        <div className="mt-6 min-h-100">{renderTab()}</div>
      </div>
    </div>
  );
};

export default PackageDetail;
