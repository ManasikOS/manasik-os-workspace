import Link from "next/link";

import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { EmptyState } from "@/components/ui/tone-badge";
import { UI_TABLE, UI_TEXT } from "@/design-tokens";
import type { AttentionItem } from "@/lib/types/dashboard";
import { TONE_TEXT } from "@/lib/ui/tone";
import { cn } from "@/lib/utils";

import DashboardCard from "./dashboard-card";

const action = (row: AttentionItem) => (
  <Button variant="outline" size="xs" className="w-44" nativeButton={false} render={<Link href={row.href} />}>
    {row.action}
  </Button>
);

/** The exceptions to clear: record, problem, deadline, owner and the next action. */
export default function AttentionRail({ rows }: { rows: AttentionItem[] }) {
  return (
    <DashboardCard title="Needs attention" description="As of now, most urgent first" href="/departure-groups?view=needs-attention">
      {rows.length === 0 ? (
        <EmptyState title="All clear" description="No open exceptions for your role." />
      ) : (
        <Table>
          <TableHeader>
            <TableRow className={UI_TABLE.headerRow}>
              <TableHead className={UI_TABLE.headCompact}>Record and problem</TableHead>
              <TableHead className={cn(UI_TABLE.headCompact, "hidden sm:table-cell")}>Deadline</TableHead>
              <TableHead className={cn(UI_TABLE.headCompact, "hidden sm:table-cell")}>Owner</TableHead>
              <TableHead className={cn(UI_TABLE.headCompact, "hidden text-right sm:table-cell")}>Next action</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody className={UI_TABLE.body}>
            {rows.map((row) => (
              <TableRow key={row.id}>
                <TableCell className={cn(UI_TABLE.cellCompact, "whitespace-normal sm:min-w-48")}>
                  <span className={cn(UI_TEXT.bodyStrong, "block")}>{row.record}</span>
                  <span className={UI_TEXT.meta}>
                    {row.problem}
                    {row.more > 0 && ` · ${row.more} more`}
                  </span>
                  <span className="mt-1 flex flex-col items-start gap-1 sm:hidden">
                    {row.deadline && (
                      <span className={UI_TEXT.meta}>
                        {row.deadline} · {row.owner ?? "No owner"}
                      </span>
                    )}
                    {action(row)}
                  </span>
                </TableCell>
                <TableCell className={cn(UI_TABLE.cellCompact, "hidden text-xs sm:table-cell", TONE_TEXT[row.tone])}>{row.deadline ?? "—"}</TableCell>
                <TableCell className={cn(UI_TABLE.cellCompact, UI_TEXT.meta, "hidden sm:table-cell")}>{row.owner ?? (row.deadline ? "No owner" : "—")}</TableCell>
                <TableCell className={cn(UI_TABLE.cellCompact, "hidden text-right sm:table-cell")}>
                  {action(row)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </DashboardCard>
  );
}
