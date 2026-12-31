"use client";

import { formatDistanceToNow } from "date-fns";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { ROLE_LABELS, type StaffRole } from "@/lib/access/departure-groups-access";
import type { StaffSessionRow } from "@/lib/data/settings/settings-repository";

import { revokeSessionsAction } from "../../team/actions";
import { SectionShell } from "../components/section-shell";
import { SettingsEmptyState } from "../components/settings-group";
import { UI_ROW, UI_STACK, UI_TEXT } from "@/design-tokens";

export function SessionsCard({
  staff,
  currentStaffId,
  canManage,
}: {
  staff: StaffSessionRow[];
  currentStaffId: string | null;
  canManage: boolean;
}) {
  const [revokingId, setRevokingId] = useState<string | null>(null);

  const revoke = async (staffId: string) => {
    setRevokingId(staffId);
    const result = await revokeSessionsAction({ staffId });
    setRevokingId(null);

    if (!result.ok) {
      toast.add({ title: "Could not revoke sessions", description: result.error });
      return;
    }
    toast.add({ title: "Sessions revoked" });
  };

  return (
    <SectionShell title="Staff sessions" description="Staff accounts by most recent activity. Revoking signs that person out.">
      {staff.length > 0 ? (
        <ul className="divide-y divide-border/20">
          {staff.map((member) => (
            <li key={member.id} className={`${UI_ROW.split} py-2.5`}>
              <div className={`${UI_STACK.xxs} min-w-0`}>
                <span className={`${UI_TEXT.bodyStrong} wrap-anywhere`}>
                  {member.full_name}
                  {member.id === currentStaffId && <span className={UI_TEXT.bodyMuted}> (you)</span>}
                </span>
                <span className={UI_TEXT.meta}>
                  {ROLE_LABELS[member.role as StaffRole] ?? member.role} · Last active:{" "}
                  {member.last_active_at
                    ? formatDistanceToNow(new Date(member.last_active_at), { addSuffix: true })
                    : "Never"}
                </span>
              </div>
              {canManage && (
                <Button
                  variant="outline"
                  size="sm"
                  className="max-sm:min-h-11"
                  aria-label={`Revoke sessions for ${member.full_name}`}
                  disabled={revokingId === member.id}
                  onClick={() => revoke(member.id)}
                >
                  Revoke
                </Button>
              )}
            </li>
          ))}
        </ul>
      ) : <SettingsEmptyState>No active staff.</SettingsEmptyState>}
    </SectionShell>
  );
}
