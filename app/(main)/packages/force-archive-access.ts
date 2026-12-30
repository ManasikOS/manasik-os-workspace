"use server";

import { getCurrentStaffRole } from "@/lib/data/departure-groups/departure-groups";
import { requireUser } from "@/lib/dal";

/** Whether to offer the force-archive form. `archivePackageAction` enforces the ADMIN rule itself. */
export async function canForceArchivePackageAction(): Promise<boolean> {
  await requireUser();
  const { role } = await getCurrentStaffRole();
  return role === "ADMIN";
}
