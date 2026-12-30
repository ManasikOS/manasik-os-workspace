"use client";

import { Card } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { UI_STACK, UI_TABLE, UI_TEXT } from "@/design-tokens";

import { ProgressBar } from "@/app/(main)/departure-groups/components/status-badges";
import type { DepartureGroupManifestRow, GroupActivityLog } from "@/app/(main)/departure-groups/types";
import { formatDateTime } from "@/app/(main)/departure-groups/utils";

export function BookingDocumentsTab({ travellers }: { travellers: DepartureGroupManifestRow[] }) {
  return (
        <Card className="p-0 overflow-x-auto no-scrollbar">
          <Table>
            <TableHeader>
              <TableRow className={UI_TABLE.headerRow}>
                {["Pilgrim", "Documents", "Progress"].map((label) => (
                  <TableHead
                    key={label}
                    className={UI_TABLE.headCompact}
                  >
                    {label}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody className={UI_TABLE.body}>
              {travellers.map((traveller) => (
                <TableRow key={traveller.id} className="hover:bg-muted/40">
                  <TableCell className={`${UI_TEXT.body} ${UI_TABLE.cellCompact}`}>
                    {traveller.fullName}
                  </TableCell>
                  <TableCell className={`${UI_TEXT.numberMuted} ${UI_TABLE.cellCompact}`}>
                    {traveller.documentsCompleted} /{" "}
                    {traveller.documentsRequired}
                  </TableCell>
                  <TableCell className={UI_TABLE.cellCompact}>
                    <ProgressBar
                      percent={traveller.documentCompletionPercent}
                    />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
  );
}

export function BookingActivityTab({ entries }: { entries: GroupActivityLog[] }) {
  return (
        <Card className="p-4">
          {entries.length === 0 ? (
            <p className={UI_TEXT.bodyMuted}>
              No activity recorded for this booking yet.
            </p>
          ) : (
            <div className={UI_STACK.card}>
              {entries.map((entry) => (
                <div key={entry.id} className={UI_STACK.xxs}>
                  <p className={UI_TEXT.body}>{entry.message}</p>
                  <p className={UI_TEXT.caption}>
                    {entry.actorName} · {formatDateTime(entry.createdAt)}
                  </p>
                </div>
              ))}
            </div>
          )}
        </Card>
  );
}
