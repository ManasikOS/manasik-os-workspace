"use client";

import { useProgressRouter as useRouter } from "@/hooks/use-progress-router";
import React, { useMemo } from "react";

import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/tone-badge";
import { UI_STACK, UI_TABLE, UI_TEXT } from "@/design-tokens";

import {
  buildReadinessMatrixRows,
  readinessStatusTone,
} from "@/lib/data/operations/operations";
import { percentTone, TONE_TEXT } from "@/lib/ui/tone";

import { useOperations } from "../../operations-store";
import { daysRemainingLabel } from "../../utils";
import StatusDot from "../status-dot";

const STATUS_LABELS: Record<string, string> = {
  READY: "Ready",
  AT_RISK: "At Risk",
  BLOCKED: "Blocked",
  NOT_STARTED: "Not Started",
};

/**
 * The cross-group readiness matrix — separate from the detailed Readiness
 * tab inside each individual group. Every percentage is clickable into the
 * exact unresolved queue that owns it; no cell renders a number without the
 * primary blocker sentence beside the row.
 */
const GroupReadinessTab = () => {
  const router = useRouter();
  const { snapshot } = useOperations();

  const rows = useMemo(
    () => buildReadinessMatrixRows(snapshot.groups),
    [snapshot.groups],
  );

  if (rows.length === 0) {
    return <EmptyState title="No active groups" />;
  }

  return (
    <Card className="overflow-hidden p-0">
      <div
        className="overflow-auto no-scrollbar w-full"
        style={{ scrollbarWidth: "none", msOverflowStyle: "none" }}
      >
        <table className="w-full text-left border-collapse">
          <thead className="sticky top-0 z-10 bg-card">
            <tr>
              <th className={`${UI_TABLE.head} text-left`}>
                Group
              </th>
              {rows[0]?.cells.map((c) => (
                <th
                  key={c.category}
                  className={`${UI_TABLE.head} text-center`}
                >
                  {c.label}
                </th>
              ))}
              <th className={`${UI_TABLE.head} text-center`}>
                Overall
              </th>
              <th className={UI_TABLE.head}>
                Status / Blocker
              </th>
            </tr>
          </thead>
          <tbody className={UI_TABLE.body}>
            {rows.map((row) => (
              <tr key={row.groupId} className="hover:bg-muted/40">
                <td className={`${UI_TABLE.cell} align-middle whitespace-nowrap`}>
                  <button
                    className="text-left"
                    onClick={() =>
                      router.push(`/departure-groups/${row.groupId}`)
                    }
                  >
                    <p className={`${UI_TEXT.bodyStrong} hover:underline`}>
                      {row.groupName}
                    </p>
                    <p className={UI_TEXT.caption}>
                      {daysRemainingLabel(row.daysUntilDeparture)}
                    </p>
                  </button>
                </td>
                {row.cells.map((cell) => (
                  <td
                    key={cell.category}
                    className={`${UI_TABLE.cell} align-middle text-center`}
                  >
                    {cell.percent === null ? (
                      <span className={UI_TEXT.meta}>—</span>
                    ) : (
                      <button
                        className="text-sm tabular-nums font-medium hover:underline"
                        onClick={() => router.push(cell.href)}
                      >
                        <span className={TONE_TEXT[percentTone(cell.percent)]}>
                          {cell.percent}%
                        </span>
                      </button>
                    )}
                  </td>
                ))}
                <td className={`${UI_TABLE.cell} align-middle text-center`}>
                  <span className={`${UI_TEXT.emphasis} tabular-nums`}>
                    {row.overall}%
                  </span>
                </td>
                <td className={`${UI_TABLE.cell} align-middle`}>
                  <div className={UI_STACK.xs}>
                    <StatusDot
                      tone={readinessStatusTone(row.status)}
                      label={STATUS_LABELS[row.status] ?? row.status}
                      className="w-fit"
                    />
                    <span className={`${UI_TEXT.caption} max-w-64`}>
                      {row.primaryBlocker}
                    </span>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
};

export default GroupReadinessTab;
