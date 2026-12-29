"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";

import { getPortalAgentSession } from "@/lib/data/portals/agent-portal-auth";
import { createAgentSubmission, listAgentAllocations } from "@/lib/data/portals/agent-portal-repository";
import { createClient } from "@/lib/supabase/server";

interface ActionResult {
  ok: boolean;
  error?: string;
}

export async function signOutAgentPortalAction(): Promise<void> {
  const supabase = createClient(await cookies());
  await supabase.auth.signOut();
  redirect("/agent-portal/login");
}

const optionalText = (max: number, message: string) =>
  z.string().trim().max(max, message).nullable().transform((value) => value || null);

const submitProspectSchema = z.object({
  packageId: z.string().uuid("Choose a package from your list.").nullable(),
  leadName: z.string().trim().min(1, "Enter who you're bringing in.").max(200, "That name is too long."),
  leadContact: optionalText(200, "That contact is too long."),
  notes: optionalText(2000, "Those notes are too long."),
});

/**
 * The one write an agent gets directly, from their own portal — submitting
 * a new prospect against a package they're allocated. RLS's "agent create
 * own submissions" policy (20261030090000_agent_portal_auth.sql) enforces
 * sales_agent_id matches their own session, but not their status or agency, so
 * both come from the session record here. Everything else about the
 * submission (status, conversion) stays a staff-only update in the CRM.
 */
export async function submitAgentProspectAction(input: z.input<typeof submitProspectSchema>): Promise<ActionResult> {
  const supabase = createClient(await cookies());
  const session = await getPortalAgentSession(supabase);
  if (!session) return { ok: false, error: "Your session could not be found." };
  if (session.status !== "ACTIVE") return { ok: false, error: "Your travel agency has suspended your portal access." };

  const parsed = submitProspectSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the details and try again." };

  try {
    const { packageId } = parsed.data;
    if (packageId) {
      const allocations = await listAgentAllocations(supabase, session.id);
      if (!allocations.some((allocation) => allocation.package_id === packageId)) {
        return { ok: false, error: "Choose a package from your list." };
      }
    }

    await createAgentSubmission(supabase, {
      ...parsed.data,
      salesAgentId: session.id,
      agencyId: session.agencyId,
      submittedByName: session.name,
    });
  } catch (cause) {
    console.error("submitAgentProspectAction failed", cause);
    return { ok: false, error: "Your prospect could not be submitted. Please try again." };
  }

  revalidatePath("/agent-portal");
  return { ok: true };
}
