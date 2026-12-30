import { notFound, redirect } from "next/navigation";
import { cookies } from "next/headers";

import { getSessionUser } from "@/lib/dal";
import {
  canRoleViewPackage,
  capabilitiesForPackages,
} from "@/lib/access/packages-access";
import { loadDynamicCapabilities } from "@/lib/access/dynamic-capabilities";
import { getCurrentStaffRole } from "@/lib/data/departure-groups/departure-groups";
import {
  getPackageActivity,
  getPackageDetail,
  getPackageUsage,
  listDepartureGroupsForPackage,
  listPackageChangeHistory,
  listPendingPackageChanges,
} from "@/lib/data/packages/packages-repository";
import { isUuid } from "@/lib/utils";
import { createClient } from "@/lib/supabase/server";

import PackageDetail from "./components/package-detail";
import type { PackageDetailTabId } from "./components/package-detail";

export default async function PackageDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ packageId: string }>;
  searchParams: Promise<{ tab?: string; edit?: string }>;
}) {
  const [{ packageId }, { tab, edit }] = await Promise.all([params, searchParams]);
  if (!isUuid(packageId)) notFound();
  // Old deep link: editing a package is now its own page (TASK-044).
  if (edit === "1") redirect(`/packages/${packageId}/edit`);

  const { role, roleId } = await getCurrentStaffRole();

  const supabase = createClient(await cookies());
  // A custom role's saved overrides, merged over its base role's hardcoded
  // default — see docs/modules/packages-production-readiness-plan.md, finding A4.
  // Read together, but nothing is used until both permission checks below have passed.
  const [can, user, pkg] = await Promise.all([
    loadDynamicCapabilities(supabase, roleId, "packages", capabilitiesForPackages(role)),
    getSessionUser(),
    getPackageDetail(packageId),
  ]);
  if (!can.viewModule || !pkg) notFound();

  if (!canRoleViewPackage(pkg.status, role, pkg.owner_id, user?.id ?? null)) {
    notFound();
  }

  const [usage, groups, activity, pendingChanges, changeHistory] = await Promise.all([
    getPackageUsage(packageId),
    // Revenue is fetched only for roles that may see finance figures (TASK-043 PKG-12).
    listDepartureGroupsForPackage(packageId, can.viewInternalFinance),
    getPackageActivity(packageId),
    listPendingPackageChanges(packageId),
    listPackageChangeHistory(packageId),
  ]);

  const validTabs: PackageDetailTabId[] = [
    "overview",
    "pricing",
    "journey",
    "services",
    "requirements",
    "group-defaults",
    "groups",
    "activity",
  ];
  const initialTab = validTabs.includes(tab as PackageDetailTabId)
    ? (tab as PackageDetailTabId)
    : "overview";

  return (
    <PackageDetail
      pkg={pkg}
      usage={usage}
      groups={groups}
      activity={activity}
      pendingChanges={pendingChanges}
      changeHistory={changeHistory}
      currentUserId={user?.id ?? null}
      can={can}
      initialTab={initialTab}
    />
  );
}
