"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "zod";

import { capabilitiesForSettings } from "@/lib/access/settings-access";
import { requireUser } from "@/lib/dal";
import { getCurrentStaffRole } from "@/lib/data/departure-groups/departure-groups";
import {
  upsertServiceAddon,
  toggleAddonActive,
  deleteServiceAddon,
  type UpsertAddonInput,
} from "@/lib/data/settings/service-addons";
import { createClient } from "@/lib/supabase/server";

/** Values mirror the column checks in supabase/migrations/20260823090000_pilgrim_customisation.sql. */
const addonSchema = z.object({
  id: z.string().uuid().optional(),
  code: z.string().trim().min(1, "Enter a code.").max(60, "That code is too long."),
  name: z.string().trim().min(1, "Enter a name.").max(200, "That name is too long."),
  description: z.string().trim().max(2000, "That description is too long.").optional(),
  category: z.enum(["ACCOMMODATION", "FLIGHT", "TRANSPORT", "RITUAL", "ASSISTANCE", "INSURANCE", "MERCHANDISE", "OTHER"]),
  defaultAmount: z.number("Enter a valid price.").min(0, "The price cannot be negative.").max(999_999_999_999, "That price is too large.").nullable(),
  currency: z.string().trim().regex(/^[A-Z]{3}$/, "Choose a valid currency.").optional(),
  unit: z.enum(["FLAT", "PER_NIGHT", "PER_DAY", "PER_KG"]),
  createsDeviation: z.boolean(),
  journeyTypes: z.array(z.enum(["HAJJ", "UMRAH"])),
  active: z.boolean().optional(),
});
const addonIdSchema = z.string().uuid();
const NOT_FOUND = { ok: false as const, error: "That add-on could not be found." };

async function requireAddonEditor(): Promise<{ ok: true } | { ok: false; error: string }> {
  await requireUser();
  const { role } = await getCurrentStaffRole();
  if (!capabilitiesForSettings(role).editOperations) return { ok: false, error: "Your role cannot edit service add-ons." };
  return { ok: true };
}

export async function upsertServiceAddonAction(input: UpsertAddonInput) {
  const guard = await requireAddonEditor();
  if (!guard.ok) return guard;
  const parsed = addonSchema.safeParse(input);
  if (!parsed.success) return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Check the details and try again." };

  const result = await upsertServiceAddon(createClient(await cookies()), parsed.data);
  if (result.ok) revalidatePath("/management/settings/service-addons");
  return result;
}

export async function toggleAddonActiveAction(id: string, active: boolean) {
  const guard = await requireAddonEditor();
  if (!guard.ok) return guard;
  if (!addonIdSchema.safeParse(id).success || typeof active !== "boolean") return NOT_FOUND;

  const result = await toggleAddonActive(createClient(await cookies()), id, active);
  if (result.ok) revalidatePath("/management/settings/service-addons");
  return result;
}

export async function deleteServiceAddonAction(id: string) {
  const guard = await requireAddonEditor();
  if (!guard.ok) return guard;
  if (!addonIdSchema.safeParse(id).success) return NOT_FOUND;

  const result = await deleteServiceAddon(createClient(await cookies()), id);
  if (result.ok) revalidatePath("/management/settings/service-addons");
  return result;
}
