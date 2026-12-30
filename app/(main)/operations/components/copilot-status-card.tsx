"use client";

import Link from "next/link";

import { Card } from "@/components/ui/card";
import { useOperations } from "../operations-store";
import StatusDot from "./status-dot";
import { formatDateTime } from "../utils";
import { UI_ROW, UI_TEXT } from "@/design-tokens";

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
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <h3 className={UI_TEXT.emphasis}>Manasik Copilot</h3>
        <StatusDot tone={copilot.enabled ? "info" : "neutral"} label={copilot.enabled ? "Reviews on" : "Reviews off"} />
        <p className={UI_TEXT.meta}>
          {reviewed} of {copilot.groups.length} active group(s) have a recorded run.
        </p>
        <Link href="/operations/approvals" className="ml-auto text-xs underline underline-offset-2">
          {pendingCount} pending approval(s)
        </Link>
      </div>

      {failed.map((g) => (
        <Link key={g.groupId} href={`/departure-groups/${g.groupId}?tab=agent`} className={`${UI_ROW.default} text-xs`}>
          <StatusDot tone="danger" label="Review failed" />
          <span className="min-w-0 truncate text-foreground">
            {g.groupName} · {formatDateTime(g.lastRunAt)}
          </span>
        </Link>
      ))}

      {pending.map((g) => (
        <p key={g.groupId} className={UI_TEXT.caption}>
          {g.groupName}: {g.pendingApprovals}
        </p>
      ))}
    </Card>
  );
}
