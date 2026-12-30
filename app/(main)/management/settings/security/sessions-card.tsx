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
        <ul className="divide-y divide-border/40">
          {staff.map((member) => (
            <li key={member.id} className="flex items-center justify-between gap-3 py-3">
              <div className="flex min-w-0 flex-col gap-0.5">
                <span className="text-sm text-foreground wrap-anywhere">
                  {member.full_name}
                  {member.id === currentStaffId && <span className="text-muted-foreground"> (you)</span>}
                </span>
                <span className="text-xs text-muted-foreground">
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
                  className="min-h-11"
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
