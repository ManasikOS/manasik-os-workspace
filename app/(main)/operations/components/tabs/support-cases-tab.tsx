"use client";

import { useMemo, useState } from "react";
import {
  TriangleAlert,
  CircleCheck,
  Hourglass,
  Inbox,
  LoaderCircle,
  OctagonAlert,
} from "lucide-react";

import { useProgressRouter as useRouter } from "@/hooks/use-progress-router";
import type { ColumnDef } from "@tanstack/react-table";
import { DataTable } from "@/components/data-table/data-table";
import { header } from "@/components/data-table/sortable-header";
import SectionHeading from "@/components/shared/section-heading";
import { FilterMenu } from "@/components/data-table/filter-menu";
import { KpiCard } from "@/components/data-table/kpi-card";
import { Tabs, TabsList, TabsTrigger } from "@/components/animate-ui/components/animate/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "@/components/ui/toast";
import { formatDateTime } from "@/app/(main)/departure-groups/utils";
import { escalateSupportRequestAction, updateSupportRequestStatusAction } from "@/app/(main)/pilgrims/actions";
import { Button } from "@/components/ui/button";
import type { CrossPilgrimSupportRow } from "@/lib/data/operations/support-repository";
import type {
  PilgrimSupportCategory,
  PilgrimSupportPriority,
  PilgrimSupportStatus,
} from "@/lib/types/pilgrims";
import { TONE_TEXT, type Tone } from "@/lib/ui/tone";

import {
  filterSupportCases,
  isSupportCaseOverdue,
  summariseSupportCases,
  type SupportCasePriorityFilter,
  type SupportCaseStatusFilter,
} from "../../support-cases";
import { UI_ICON, UI_ROW, UI_STACK, UI_TEXT } from "@/design-tokens";
import StatusDot from "../status-dot";

const CATEGORY_LABELS: Record<PilgrimSupportCategory, string> = {
  MOBILITY: "Mobility",
  MEDICAL: "Medical",
  DIETARY: "Dietary",
  FLIGHT: "Flight",
  ROOMING: "Rooming",
  DOCUMENT: "Document",
  PAYMENT: "Payment",
  COMPLAINT: "Complaint",
  OTHER: "Other",
};

const PRIORITY_LABELS: Record<PilgrimSupportPriority, string> = {
  LOW: "Low",
  NORMAL: "Normal",
  HIGH: "High",
  URGENT: "Urgent",
};

const PRIORITY_TONE: Record<PilgrimSupportPriority, Tone> = {
  LOW: "neutral",
  NORMAL: "info",
  HIGH: "warning",
  URGENT: "danger",
};

const STATUS_LABELS: Record<PilgrimSupportStatus, string> = {
  OPEN: "Open",
  IN_PROGRESS: "In Progress",
  RESOLVED: "Resolved",
  CANCELLED: "Cancelled",
};

const STATUS_TONE: Record<PilgrimSupportStatus, Tone> = {
  OPEN: "danger",
  IN_PROGRESS: "warning",
  RESOLVED: "success",
  CANCELLED: "neutral",
};

const titleCase = (value: string) => value.charAt(0) + value.slice(1).toLowerCase();

interface SupportCasesQueueProps {
  requests: CrossPilgrimSupportRow[];
  canManage: boolean;
}

/**
 * Cross-pilgrim support case triage. Cases are raised and detailed on each
 * pilgrim's own Support tab; this queue only reads across them and changes a
 * case's status through the existing `updateSupportRequestStatusAction`, which
 * enforces its own permission check.
 */
export default function SupportCasesQueue({ requests, canManage }: SupportCasesQueueProps) {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<SupportCaseStatusFilter>("OPEN_ALL");
  const [priority, setPriority] = useState<SupportCasePriorityFilter>("ALL");
  const [now] = useState(() => Date.now());

  const filtered = useMemo(
    () => filterSupportCases(requests, { search, status, priority }),
    [requests, search, status, priority],
  );
  const summary = useMemo(() => summariseSupportCases(requests, now), [requests, now]);

  const changeStatus = async (row: CrossPilgrimSupportRow, next: PilgrimSupportStatus) => {
    const result = await updateSupportRequestStatusAction({
      pilgrimId: row.pilgrimId,
      requestId: row.id,
      status: next,
    });
    if (!result.ok) {
      toast.add({ title: "Could not update case", description: result.error });
      return;
    }
    toast.add({ title: `Case marked ${STATUS_LABELS[next].toLowerCase()}` });
  };

  const escalate = async (row: CrossPilgrimSupportRow) => {
    const result = await escalateSupportRequestAction({
      pilgrimId: row.pilgrimId,
      requestId: row.id,
      toRole: "ADMIN",
      reason: "Past its SLA due date.",
    });
    if (!result.ok) {
      toast.add({ title: "Could not escalate case", description: result.error });
      return;
    }
    toast.add({ title: "Case escalated to Admin" });
    router.refresh();
  };

  const columns: ColumnDef<CrossPilgrimSupportRow>[] = [
    {
      id: "case",
      header: header("Case"),
      cell: ({ row: { original: r } }) => (
        <div className={UI_STACK.xxs}>
          <span className={UI_TEXT.body}>{r.title}</span>
          {r.raisedByPortal && <span className={UI_TEXT.caption}>Raised via pilgrim portal</span>}
          {r.escalatedToRole && (
            <span className={`text-[11px] ${TONE_TEXT.warning}`}>Escalated to {r.escalatedToRole}</span>
          )}
          {r.supplierName && <span className={UI_TEXT.caption}>Supplier: {r.supplierName}</span>}
        </div>
      ),
    },
    { id: "pilgrim", header: header("Pilgrim"), cell: ({ row }) => <span className={UI_TEXT.body}>{row.original.pilgrimName}</span> },
    {
      id: "group",
      header: header("Group"),
      cell: ({ row: { original: r } }) => (
        <span className="text-xs text-foreground">
          {r.groupName ? (
            <>
              {r.groupName} <span className="text-muted-foreground">· {r.groupCode}</span>
            </>
          ) : (
            "—"
          )}
        </span>
      ),
    },
    { id: "category", header: header("Category"), cell: ({ row }) => <span className="text-xs text-foreground">{CATEGORY_LABELS[row.original.category]}</span> },
    {
      id: "priority",
      header: header("Priority"),
      cell: ({ row }) => <StatusDot tone={PRIORITY_TONE[row.original.priority]} label={PRIORITY_LABELS[row.original.priority]} />,
    },
    {
      id: "owner",
      header: header("Owner"),
      cell: ({ row }) => (
        <span className="text-xs text-foreground">
          {titleCase(row.original.escalatedToRole ?? row.original.assignedRole)} team
        </span>
      ),
    },
    {
      id: "sla",
      header: header("SLA"),
      cell: ({ row: { original: r } }) =>
        r.slaDueAt ? (
          <span className={`text-xs ${isSupportCaseOverdue(r, now) ? "text-destructive" : "text-foreground"}`}>
            {formatDateTime(r.slaDueAt)}
          </span>
        ) : (
          <span className={UI_TEXT.meta}>—</span>
        ),
    },
    {
      id: "status",
      header: header("Status"),
      cell: ({ row }) => <StatusDot tone={STATUS_TONE[row.original.status]} label={STATUS_LABELS[row.original.status]} />,
    },
    ...(canManage
      ? [
          {
            id: "actions",
            header: header(""),
            cell: ({ row: { original: r } }) => (
              <div className={UI_ROW.tight} onClick={(e) => e.stopPropagation()}>
                {isSupportCaseOverdue(r, now) && !r.escalatedAt && (
                  <Button variant="ghost" size="sm" onClick={() => escalate(r)}>
                    Escalate
                  </Button>
                )}
                {r.status !== "RESOLVED" && r.status !== "CANCELLED" && (
                  <Select value={r.status} onValueChange={(value) => changeStatus(r, value as PilgrimSupportStatus)}>
                    <SelectTrigger className="h-8 w-36 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="OPEN">Open</SelectItem>
                      <SelectItem value="IN_PROGRESS">In Progress</SelectItem>
                      <SelectItem value="RESOLVED">Resolved</SelectItem>
                      <SelectItem value="CANCELLED">Cancelled</SelectItem>
                    </SelectContent>
                  </Select>
                )}
              </div>
            ),
          } satisfies ColumnDef<CrossPilgrimSupportRow>,
        ]
      : []),
  ];

  return (
    <div className="flex flex-col gap-6">
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-4">
        <KpiCard icon={<Inbox className={UI_ICON.mdMuted} />} title="Open" value={String(summary.open)} />
        <KpiCard
          icon={<OctagonAlert className={UI_ICON.mdMuted} />}
          title="Urgent, unresolved"
          value={String(summary.urgentUnresolved)}
          desc={
            summary.urgentUnresolved > 0 ? (
              <span className={`${UI_ROW.tight} text-destructive`}>
                <TriangleAlert className="size-3" /> Needs immediate attention
              </span>
            ) : undefined
          }
        />
        <KpiCard icon={<LoaderCircle className={UI_ICON.mdMuted} />} title="In progress" value={String(summary.inProgress)} />
        <KpiCard icon={<CircleCheck className={UI_ICON.mdMuted} />} title="Resolved" value={String(summary.resolved)} />
        <KpiCard
          icon={<Hourglass className={UI_ICON.mdMuted} />}
          title="Overdue (SLA)"
          value={String(summary.overdue)}
          desc={
            summary.overdue > 0 ? (
              <span className={`${UI_ROW.tight} text-destructive`}>
                <TriangleAlert className="size-3" /> Past their SLA due date
              </span>
            ) : undefined
          }
        />
      </div>

      <Tabs value={status} onValueChange={(value) => setStatus(value as SupportCaseStatusFilter)}>
        <TabsList>
          {(["OPEN_ALL", "OPEN", "IN_PROGRESS", "RESOLVED", "CANCELLED", "ALL"] as const).map((key) => (
            <TabsTrigger key={key} value={key}>
              {key === "OPEN_ALL" ? "Open + In Progress" : key === "ALL" ? "All" : STATUS_LABELS[key]}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      <DataTable
        heading={<SectionHeading title="Support Cases" />}
        columns={columns}
        data={filtered}
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search title, pilgrim, or group…"
        resetPageToken={`${status}-${priority}-${search}`}
        emptyMessage="No cases found. Try a different search or filter."
        onRowClick={(row) => router.push(`/pilgrims/${row.pilgrimId}?tab=support`)}
        toolbar={
          <FilterMenu
            groups={[{
              key: "priority",
              label: "Priority",
              value: priority,
              options: (["URGENT", "HIGH", "NORMAL", "LOW"] as const).map((value) => ({ value, label: PRIORITY_LABELS[value] })),
            }]}
            onChange={(_key, value) => setPriority(value as SupportCasePriorityFilter)}
            onClear={() => setPriority("ALL")}
          />
        }
      />
    </div>
  );
}
