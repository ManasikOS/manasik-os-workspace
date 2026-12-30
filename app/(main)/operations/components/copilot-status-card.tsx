"use client";

import Link from "next/link";

import { Card } from "@/components/ui/card";
import { ToneBadge } from "@/components/ui/tone-badge";

import { useOperations } from "../operations-store";
import { formatDateTime } from "../utils";

/** What Manasik Copilot actually did on the active groups: reviews, failures and what awaits a person. */
export default function CopilotStatusCard() {
  const { copilot } = useOperations();
  if (!copilot) return null;

  // NOOP means Copilot checked and found nothing changed, which is a successful run.
  const failed = copilot.groups.filter((g) => g.lastStatus !== null && !["OK", "NOOP"].includes(g.lastStatus));
  const reviewed = copilot.groups.filter((g) => g.lastStatus !== null).length;
  const pending = copilot.groups.filter((g) => g.pendingApprovals > 0);
  const pendingCount = pending.reduce((sum, g) => sum + g.pendingApprovals, 0);

  return (
    <Card className="gap-2">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-foreground">Manasik Copilot</h3>
        <ToneBadge tone={copilot.enabled ? "info" : "neutral"} label={copilot.enabled ? "Reviews on" : "Reviews off"} />
      </div>
      <p className="text-xs text-muted-foreground">
        {reviewed} of {copilot.groups.length} active group(s) have a recorded run.
      </p>

      {failed.map((g) => (
        <Link key={g.groupId} href={`/departure-groups/${g.groupId}?tab=agent`} className="flex items-center gap-2 text-xs">
          <ToneBadge tone="danger" label="Review failed" />
          <span className="min-w-0 truncate text-foreground">
            {g.groupName} · {formatDateTime(g.lastRunAt)}
          </span>
        </Link>
      ))}

      <Link href="/operations/approvals" className="text-xs underline underline-offset-2">
        {pendingCount} pending approval(s)
      </Link>
      {pending.map((g) => (
        <p key={g.groupId} className="text-[11px] text-muted-foreground">
          {g.groupName}: {g.pendingApprovals}
        </p>
      ))}
    </Card>
  );
}
