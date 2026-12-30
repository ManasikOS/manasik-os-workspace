"use client";

import { FilterMenu } from "@/components/data-table/filter-menu";
import { useTableFilters } from "../../use-table-filters";
import type { ColumnDef } from "@tanstack/react-table";
import React, { useState } from "react";

import { DataTable } from "@/components/data-table/data-table";
import { header } from "@/components/data-table/sortable-header";
import SectionHeading from "@/components/shared/section-heading";
import { Button } from "@/components/ui/button";
import { EmptyState, PersonChip, ToneBadge } from "@/components/ui/tone-badge";
import { UI_ROW, UI_STACK, UI_TEXT } from "@/design-tokens";
import { useProgressRouter as useRouter } from "@/hooks/use-progress-router";
import { readinessStatusTone } from "@/lib/data/operations/operations";

import { useOperations } from "../../operations-store";
import type { OperationsGuideBoardRow } from "../../types";
import { daysRemainingLabel } from "../../utils";
import AssignGuideDialog from "../assign-guide-dialog";

const READINESS_LABELS: Record<string, string> = {
  READY: "Ready",
  AT_RISK: "At Risk",
  BLOCKED: "Blocked",
  NOT_STARTED: "Not Started",
};

/**
 * The people and day-of-travel execution layer. Run sheets, manifests and emergency-contact
 * export already exist per group, so this board only surfaces the cross-group gaps
 * (unassigned guide, missing WhatsApp group or emergency contact) and hands off to them.
 */
const GuidesBriefingsTab = () => {
  const router = useRouter();
  const { snapshot, can, guideOptions } = useOperations();
  const [assignTarget, setAssignTarget] = useState<OperationsGuideBoardRow | null>(null);
  const [search, setSearch] = useState("");
  const { filters, setFilter, clearFilters } = useTableFilters("guides", { readiness: "ALL", guide: "ALL" });

  if (snapshot.guideBoard.length === 0) {
    return <EmptyState title="No active groups" />;
  }

  const query = search.trim().toLowerCase();
  const rows = snapshot.guideBoard.filter(
    (g) =>
      (filters.readiness === "ALL" || g.readinessStatus === filters.readiness) &&
      (filters.guide === "ALL" || (g.primaryGuideName ? "ASSIGNED" : "UNASSIGNED") === filters.guide) &&
      [g.groupName, g.primaryGuideName, g.backupGuideName].some((value) => value?.toLowerCase().includes(query)),
  );

  const columns: ColumnDef<OperationsGuideBoardRow>[] = [
    {
      id: "group",
      header: header("Group"),
      cell: ({ row }) => (
        <div className={UI_STACK.xxs}>
          <span className={UI_TEXT.bodyStrong}>{row.original.groupName}</span>
          <span className={UI_TEXT.caption}>
            {daysRemainingLabel(row.original.daysUntilDeparture)} · {row.original.pilgrimCount} pilgrims
          </span>
        </div>
      ),
    },
    { id: "primary", header: header("Primary Guide"), cell: ({ row }) => <PersonChip name={row.original.primaryGuideName} /> },
    { id: "backup", header: header("Backup Guide"), cell: ({ row }) => <PersonChip name={row.original.backupGuideName} /> },
    {
      id: "whatsapp",
      header: header("WhatsApp Group"),
      cell: ({ row }) => (
        <ToneBadge
          tone={row.original.hasWhatsappGroup ? "success" : "warning"}
          label={row.original.hasWhatsappGroup ? "Created" : "Missing"}
        />
      ),
    },
    {
      id: "emergency",
      header: header("Emergency Contact"),
      cell: ({ row }) => (
        <ToneBadge
          tone={row.original.hasEmergencyContact ? "success" : "danger"}
          label={row.original.hasEmergencyContact ? "Available" : "Missing"}
        />
      ),
    },
    {
      id: "readiness",
      header: header("Readiness"),
      cell: ({ row }) => (
        <ToneBadge
          tone={readinessStatusTone(row.original.readinessStatus)}
          label={READINESS_LABELS[row.original.readinessStatus] ?? row.original.readinessStatus}
        />
      ),
    },
    {
      id: "actions",
      meta: { pin: "right" },
      header: header(""),
      cell: ({ row }) => (
        <div className={UI_ROW.tight} onClick={(event) => event.stopPropagation()}>
          {can.assignGuide && (
            <Button variant="ghost" size="sm" onClick={() => setAssignTarget(row.original)}>
              Assign Guide
            </Button>
          )}
          <Button variant="ghost" size="sm" onClick={() => router.push(`/departure-groups/${row.original.groupId}?tab=guide`)}>
            Open
          </Button>
        </div>
      ),
    },
  ];

  return (
    <>
      <DataTable
        heading={<SectionHeading title="Guides & Briefings" />}
        columns={columns}
        data={rows}
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search group or guide…"
        toolbar={
          <FilterMenu
            groups={[
              { key: "readiness", label: "Readiness", value: filters.readiness, options: Object.entries(READINESS_LABELS).map(([value, label]) => ({ value, label })) },
              { key: "guide", label: "Primary Guide", value: filters.guide, options: [{ value: "ASSIGNED", label: "Assigned" }, { value: "UNASSIGNED", label: "Unassigned" }] },
            ]}
            onChange={(key, value) => setFilter(key, value)}
            onClear={clearFilters}
          />
        }
        resetPageToken={`${search}-${JSON.stringify(filters)}`}
        onRowClick={(g) => router.push(`/departure-groups/${g.groupId}?tab=guide`)}
      />

      <AssignGuideDialog
        group={assignTarget}
        guideOptions={guideOptions}
        open={assignTarget !== null}
        onClose={() => setAssignTarget(null)}
      />
    </>
  );
};

export default GuidesBriefingsTab;
