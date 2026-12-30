"use client";

import { ArrowRight } from "lucide-react";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { EmptyState, ProgressBar } from "@/components/ui/tone-badge";
import { UI_ICON, UI_ROW, UI_STACK, UI_TABLE, UI_TEXT } from "@/design-tokens";
import { readinessStatusTone, supplierStatusTone } from "@/lib/data/operations/operations";
import { percentTone, type Tone } from "@/lib/ui/tone";

import type { OperationsGroupSummary, OperationsServiceLine } from "../types";
import { daysRemainingLabel } from "../utils";
import StatusDot from "./status-dot";

const STATUS_LABELS: Record<string, string> = {
  READY: "Ready",
  AT_RISK: "At Risk",
  BLOCKED: "Blocked",
  NOT_STARTED: "Not Started",
};

const GROUP_STATUS_LABELS: Record<string, string> = {
  PLANNING: "Planning",
  PREPARING: "Preparing",
  READY_TO_DEPART: "Ready to Depart",
};

function sentenceCase(status: string): string {
  return status.replaceAll("_", " ").toLowerCase().replace(/^./, (c) => c.toUpperCase());
}

const COLUMNS = ["Group", "Readiness", "Flights", "Hotels", "Visa due", "Overdue pay", "Guide"];

// Tighter than the shared table padding so all eight columns fit beside the right rail.
const CELL = "px-1.5 py-2.5";
const HEAD = "h-9 px-1.5 text-xs font-medium text-muted-foreground";

/** One service shows its status; several hotels collapse into confirmed / total. */
function ServiceCell({ lines }: { lines: OperationsServiceLine[] }) {
  if (lines.length === 0) return <span className={UI_TEXT.meta}>—</span>;
  if (lines.length === 1) {
    return <StatusDot tone={supplierStatusTone(lines[0].status)} label={sentenceCase(lines[0].status)} />;
  }
  const done = lines.filter((line) => supplierStatusTone(line.status) === "success").length;
  const tone: Tone = done === lines.length ? "success" : "warning";
  return <StatusDot tone={tone} label={`${done}/${lines.length}`} className="tabular-nums" />;
}

/** A count of outstanding items: zero is quiet, the column header says what is counted. */
function CountCell({ count, noun }: { count: number; noun: string }) {
  if (count === 0) return <span className={UI_TEXT.meta}>Clear</span>;
  return (
    <span title={`${count} ${noun}`}>
      <StatusDot tone="warning" label={String(count)} className="tabular-nums" />
      <span className="sr-only"> {noun}</span>
    </span>
  );
}

interface UpcomingGroupsBoardProps {
  groups: OperationsGroupSummary[];
  limit?: number;
  onSeeAll?: () => void;
}

/** One row per group, sorted by departure date: the Overview tab's mission control board. */
const UpcomingGroupsBoard = ({ groups, limit, onSeeAll }: UpcomingGroupsBoardProps) => {
  const shown = limit ? groups.slice(0, limit) : groups;

  if (groups.length === 0) {
    return (
      <EmptyState
        title="No active groups"
        description="Nothing is currently in Planning, Preparing or Ready to Depart."
      />
    );
  }

  return (
    <Card className="gap-2">
      <Table>
        <TableHeader>
          <TableRow className={UI_TABLE.headerRow}>
            {COLUMNS.map((column) => (
              <TableHead key={column} className={HEAD}>
                {column}
              </TableHead>
            ))}
            <TableHead className={HEAD}>
              <span className="sr-only">Open</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody className={UI_TABLE.body}>
          {shown.map((g) => (
            <TableRow key={g.id} className="border-border/20">
              <TableCell className={`${CELL} min-w-36 whitespace-normal`}>
                <p className={UI_TEXT.bodyStrong}>{g.groupName}</p>
                <p className={`${UI_TEXT.caption} tabular-nums`}>
                  {daysRemainingLabel(g.daysUntilDeparture)} · {g.pilgrimCount}/{g.capacity} ·{" "}
                  {GROUP_STATUS_LABELS[g.groupStatus] ?? g.groupStatus}
                </p>
              </TableCell>
              <TableCell className={CELL}>
                <div className={`${UI_STACK.field} w-28`}>
                  <div className={`${UI_ROW.default} justify-between`}>
                    <StatusDot
                      tone={readinessStatusTone(g.readinessStatus)}
                      label={STATUS_LABELS[g.readinessStatus] ?? g.readinessStatus}
                    />
                    <span className={UI_TEXT.number}>{g.readinessScore}%</span>
                  </div>
                  <ProgressBar percent={g.readinessScore} tone={percentTone(g.readinessScore)} className="h-0.5" />
                </div>
              </TableCell>
              <TableCell className={CELL}>
                <ServiceCell lines={g.serviceLines.filter((line) => line.tab === "flights")} />
              </TableCell>
              <TableCell className={CELL}>
                <ServiceCell lines={g.serviceLines.filter((line) => line.tab === "hotels")} />
              </TableCell>
              <TableCell className={CELL}>
                <CountCell count={g.visaPendingCount} noun="pending" />
              </TableCell>
              <TableCell className={CELL}>
                {g.paymentsOverdueCount === null ? (
                  <span className={UI_TEXT.meta}>—</span>
                ) : (
                  <CountCell count={g.paymentsOverdueCount} noun="overdue" />
                )}
              </TableCell>
              <TableCell className={CELL}>
                <StatusDot
                  tone={g.primaryGuideName ? "success" : "danger"}
                  label={g.primaryGuideName ? "Yes" : "None"}
                />
              </TableCell>
              <TableCell className={`${CELL} text-right`}>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Open ${g.groupName}`}
                  render={<Link href={`/departure-groups/${g.id}`} />}
                >
                  <ArrowRight className={UI_ICON.sm} />
                </Button>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      {onSeeAll && limit && groups.length > limit && (
        <Button variant="ghost" size="sm" className="self-start text-muted-foreground" onClick={onSeeAll}>
          Show all {groups.length} groups →
        </Button>
      )}
    </Card>
  );
};

export default UpcomingGroupsBoard;
