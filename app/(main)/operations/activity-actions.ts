"use server";

import { cookies } from "next/headers";
import { z } from "zod";

import { capabilitiesForOperations } from "@/lib/access/operations-access";
import { requireUser } from "@/lib/dal";
import { getCurrentStaffRole } from "@/lib/data/departure-groups/departure-groups";
import { loadActivityPage, type ActivityPage } from "@/lib/data/operations/operations-insights-repository";
import { createClient } from "@/lib/supabase/server";

const filtersSchema = z.object({
  groupId: z.string().trim().min(1).nullable(),
  actorName: z.string().trim().min(1).nullable(),
  search: z.string().trim().max(100),
  highImpactOnly: z.boolean(),
  page: z.number().int().min(0).max(100_000),
});

export async function loadOperationsActivityAction(
  input: unknown,
): Promise<{ ok: true; page: ActivityPage } | { ok: false; error: string }> {
  await requireUser();
  const { role, agencyId } = await getCurrentStaffRole();
  const can = capabilitiesForOperations(role);
  // The same rule as the tab: the trail is for roles that see the supplier board.
  if (!agencyId || !can.viewSupplierBoard) return { ok: false, error: "Your role cannot view activity." };

  const parsed = filtersSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Invalid filter." };

  try {
    const client = createClient(await cookies());
    return {
      ok: true,
      page: await loadActivityPage(client, agencyId, parsed.data, { seesMoney: can.viewFinanceBlockers }),
    };
  } catch (cause) {
    console.error("[operations] could not load activity:", cause);
    return { ok: false, error: "Could not load the activity trail." };
  }
}
