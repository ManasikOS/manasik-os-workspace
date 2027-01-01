"use client";

import { useLocale } from "next-intl";
import { useTranslations } from "next-intl";
import { useDataLabel } from "@/lib/i18n/use-data-label";
import SectionHeading from "@/components/shared/section-heading";
import { useDepartureCapabilities } from "@/app/(main)/departure-groups/capabilities-context";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { toast } from "@/components/ui/toast";
import { type StaffRole } from "@/lib/access/departure-groups-access";
import { cn } from "@/lib/utils";
import {
  Ban,
  CheckCircle2,
  FileText,
  Loader2,
  Lock,
  MinusCircle,
  MoreHorizontal,
} from "lucide-react";
import type { ColumnDef } from "@tanstack/react-table";
import { DataTable } from "@/components/data-table/data-table";
import { FilterMenu } from "@/components/data-table/filter-menu";
import { header } from "@/components/data-table/sortable-header";
import React, { useMemo, useState, useTransition } from "react";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

import { updateReadinessItemAction } from "../../../actions";
import {
  PersonChip,
  ProgressBar,
  ReadinessItemStatusBadge,
} from "../../../components/status-badges";
import type {
  DepartureGroupReadinessItem,
  DepartureGroupReadinessSummary,
  ReadinessItemStatus,
} from "../../../types";
import {
  READINESS_ITEM_STATUS_LABELS,
  formatDate,
  percentTone,
  readinessTone,
} from "../../../utils";
import MountWhenOpened from "../../../components/mount-when-opened";
import { lazyDialog } from "@/lib/lazy-dialog";
import { UI_ICON, UI_STACK, UI_TEXT } from "@/design-tokens";

const loadReadinessItemDrawer = () =>
  import("../readiness-item-drawer");
const ReadinessItemDrawer = lazyDialog(loadReadinessItemDrawer);

interface ReadinessTabProps {
  recordIds?: string[];
  items: DepartureGroupReadinessItem[];
  summary: DepartureGroupReadinessSummary;
  role: StaffRole;
}

const CATEGORY_LABELS: Record<string, string> = {
  FLIGHT: "Flight",
  HOTEL: "Hotel",
  TRANSPORT: "Transport",
  PAYMENT: "Payment",
  DOCUMENT: "Document",
  VISA: "Visa",
  ROOMING: "Rooming",
  GUIDE: "Guide",
  MANIFEST: "Manifest",
  CATERING: "Catering",
  OTHER: "Other",
};

const ROLE_LABELS: Record<string, string> = {
  ADMIN: "Admin",
  OPERATIONS: "Operations",
  VISA: "Visa",
  FINANCE: "Finance",
  GUIDE: "Guide",
  MARKETING: "Marketing",
};

const STATUS_FILTERS: ReadinessItemStatus[] = [
  "BLOCKED",
  "AT_RISK",
  "IN_PROGRESS",
  "NOT_STARTED",
  "COMPLETE",
];

/**
 * The live version of the checklist copied from the Package Template. The score
 * is weighted, not a raw item count — a blocked hotel confirmation cannot be
 * offset by finished communication tasks.
 */
const ReadinessTab = ({ items, summary, role, recordIds }: ReadinessTabProps) => {
  const locale = useLocale();
  const td = useTranslations("detail");
  const say = useDataLabel();
  const can = useDepartureCapabilities(role);
  const [statusFilter, setStatusFilter] = useState<ReadinessItemStatus | "ALL">(
    "ALL",
  );
  const [selected, setSelected] = useState<DepartureGroupReadinessItem | null>(
    null,
  );
  const [isPending, startTransition] = useTransition();
  const [search, setSearch] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);

  const rows = useMemo(
    () => {
      if (recordIds) {
        const affected = new Set(recordIds);
        return items.filter((item) => affected.has(item.id));
      }
      return statusFilter === "ALL" ? items : items.filter((item) => item.status === statusFilter);
    },
    [items, recordIds, statusFilter],
  );

  /**
   * The row menu's one-click verdicts. Anything that needs an owner, a date or
   * a URL opens the drawer instead — a dropdown is the wrong place to type.
   */
  const setStatus = (
    item: DepartureGroupReadinessItem,
    status: ReadinessItemStatus,
    successTitle: string,
  ) => {
    setBusyId(item.id);
    startTransition(async () => {
      const result = await updateReadinessItemAction({
        id: item.id,
        departureGroupId: item.departureGroupId,
        status,
        // Parking a required item is only meaningful together with clearing the
        // required flag, so the two travel as one edit.
        ...(status === "NOT_REQUIRED" ? { required: false } : {}),
      });
      setBusyId(null);

      if (!result.ok) {
        toast.add({
          title: say("Could not update requirement"),
          description: result.error,
        });
        return;
      }
      toast.add({ title: say(successTitle), description: result.label });
    });
  };

  const searchTerm = search.trim().toLowerCase();
  const searchedRows = searchTerm
    ? rows.filter((item) =>
        [
          item.label,
          CATEGORY_LABELS[item.category],
          item.assignedToName ?? "",
          ROLE_LABELS[item.responsibleRole],
        ].some((value) => value.toLowerCase().includes(searchTerm)),
      )
    : rows;

  const columns: ColumnDef<DepartureGroupReadinessItem>[] = [
    {
      id: "requirement",
      header: header(say("Requirement")),
      cell: ({ row: { original: item } }) => (
        <>
          <p className={UI_TEXT.body}>{say(item.label)}</p>
          {!item.required && <span className={UI_TEXT.caption}>{say("Optional")}</span>}
        </>
      ),
    },
    {
      id: "category",
      header: header(say("Category")),
      cell: ({ row: { original: item } }) => (
        <Badge variant="outline" className={UI_TEXT.micro}>
          {say(CATEGORY_LABELS[item.category])}
        </Badge>
      ),
    },
    {
      id: "owner",
      header: header(say("Owner")),
      cell: ({ row: { original: item } }) => (
        <div className={UI_STACK.xs}>
          <PersonChip name={item.assignedToName} />
          <span className={UI_TEXT.caption}>{say(ROLE_LABELS[item.responsibleRole])}</span>
        </div>
      ),
    },
    {
      id: "due",
      header: header(say("Due")),
      cell: ({ row: { original: item } }) => (
        <>
          <span className="text-xs text-foreground">{item.dueLabel}</span>
          {item.dueAt && (
            <span className={`${UI_TEXT.caption} block`}>{formatDate(item.dueAt, locale)}</span>
          )}
        </>
      ),
    },
    {
      id: "status",
      header: header(say("Status")),
      cell: ({ row: { original: item } }) => (
        <div className={UI_STACK.xs}>
          <ReadinessItemStatusBadge value={item.status} />
          {item.autoSourceHint && (
            <span className="text-xs text-muted-foreground inline-flex items-center gap-1">
              <Lock className={UI_ICON.xs} />{" "}{say("Tracked from")}{" "}{item.autoSourceHint}
            </span>
          )}
        </div>
      ),
    },
    {
      id: "evidence",
      header: header(say("Evidence")),
      cell: ({ row: { original: item } }) =>
        item.evidenceUrl ? (
          <a
            href={item.evidenceUrl}
            target="_blank"
            rel="noreferrer"
            onClick={(event) => event.stopPropagation()}
            className="text-xs text-primary hover:underline inline-flex items-center gap-1"
          >
            <FileText className={UI_ICON.sm} />{" "}{say("View")}
          </a>
        ) : (
          <span className={UI_TEXT.meta}>—</span>
        ),
    },
    {
      id: "actions",
      header: "",
      meta: { align: "right" },
      cell: ({ row: { original: item } }) => (
        <DropdownMenu>
          <DropdownMenuTrigger
            onClick={(event) => event.stopPropagation()}
            render={
              <Button
                variant="ghost"
                size="icon"
                aria-label={td("actionsFor", { name: item.label })}
              >
                {isPending && busyId === item.id ? (
                  <Loader2 className="animate-spin" />
                ) : (
                  <MoreHorizontal />
                )}
              </Button>
            }
          />
          <DropdownMenuContent
            align="end"
            onClick={(event) => event.stopPropagation()}
          >
            <DropdownMenuItem onClick={() => setSelected(item)}>
              {say("Open Requirement")}
            </DropdownMenuItem>
            {can.manageReadiness && (
              <>
                <DropdownMenuSeparator />
                {/* A derived item reports what the hotel, flight,
                    payment or document rows actually say, so its
                    status is not offered here — only the scoping
                    decision and the drawer fields are. */}
                {!item.autoSource &&
                  item.status !== "COMPLETE" && (
                    <DropdownMenuItem
                      onClick={() =>
                        setStatus(
                          item,
                          "COMPLETE",
                          "Requirement completed",
                        )
                      }
                    >
                      <CheckCircle2 />{" "}{say("Mark Complete")}
                    </DropdownMenuItem>
                  )}
                {!item.autoSource &&
                  item.status !== "BLOCKED" && (
                    <DropdownMenuItem
                      onClick={() =>
                        setStatus(
                          item,
                          "BLOCKED",
                          "Requirement marked blocked",
                        )
                      }
                    >
                      <Ban />{" "}{say("Mark Blocked")}
                    </DropdownMenuItem>
                  )}
                {item.status !== "NOT_REQUIRED" && (
                  <DropdownMenuItem
                    onClick={() =>
                      setStatus(
                        item,
                        "NOT_REQUIRED",
                        "Requirement marked not required",
                      )
                    }
                  >
                    <MinusCircle />{" "}{say("Mark Not Required")}
                  </DropdownMenuItem>
                )}
                <DropdownMenuSeparator />
                {/* Owner, due date and evidence all need typing,
                    so they belong in the drawer, not a menu. */}
                <DropdownMenuItem
                  onClick={() => setSelected(item)}
                >
                  {say("Assign Owner / Due Date / Evidence")}
                </DropdownMenuItem>
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      ),
    },
  ];

  return (
    <div className={UI_STACK.page}>
      <MountWhenOpened open={selected !== null}>
        <ReadinessItemDrawer
          item={selected}
          canEdit={can.manageReadiness}
          open={selected !== null}
          onClose={() => setSelected(null)}
        />
      </MountWhenOpened>

      {/* Score header */}
      <Card className="gap-4">
        <SectionHeading
          title={say("Departure readiness")}
          act={
            <span className={UI_TEXT.meta}>
              {say("Weighted by category criticality")}
            </span>
          }
        />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className={UI_STACK.field}>
            <span className="text-4xl font-bold tabular-nums text-foreground">
              {summary.score}%
            </span>
            <ProgressBar
              percent={summary.score}
              tone={
                summary.status === "NOT_STARTED"
                  ? "neutral"
                  : readinessTone(summary.status)
              }
            />
          </div>
          <div className={UI_STACK.xxs}>
            <span className={UI_TEXT.meta}>{say("Blocked or at risk")}</span>
            <span
              className={cn(
                "text-2xl font-bold tabular-nums",
                summary.blockerCount > 0
                  ? "text-destructive"
                  : "text-foreground",
              )}
            >
              {summary.blockerCount}
            </span>
          </div>
          <div className={UI_STACK.xxs}>
            <span className={UI_TEXT.meta}>{say("Due today")}</span>
            <span className="text-2xl font-bold tabular-nums text-foreground">
              {summary.dueTodayCount}
            </span>
          </div>
          <div className={UI_STACK.xxs}>
            <span className={UI_TEXT.meta}>
              {say("Due in next 7 days")}
            </span>
            <span className="text-2xl font-bold tabular-nums text-foreground">
              {summary.dueInSevenDaysCount}
            </span>
          </div>
        </div>

        {summary.categories.length > 0 && (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 pt-2">
            {summary.categories.map((category) => (
              <div key={category.category} className={UI_STACK.xs}>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-foreground">{say(category.label)}</span>
                  <span className="tabular-nums font-semibold text-foreground">
                    {category.percent}%
                  </span>
                </div>
                <ProgressBar
                  percent={category.percent}
                  tone={percentTone(category.percent)}
                />
              </div>
            ))}
          </div>
        )}
      </Card>

      <DataTable
        heading={
          <div className="flex flex-col gap-4">
            <SectionHeading
              title={say("Readiness checklist")}
              act={
                <span className={UI_TEXT.meta}>
                  {items.length}{" "}{say("requirement")}{items.length === 1 ? "" : "s"}{" "}{say("copied from the package")}
                </span>
              }
            />
          </div>
        }
        toolbar={
          !recordIds && (
            <FilterMenu
              groups={[
                {
                  key: "status",
                  label: say("Status"),
                  value: statusFilter,
                  options: STATUS_FILTERS.map((status) => ({
                    value: status,
                    label: say(READINESS_ITEM_STATUS_LABELS[status]),
                  })),
                },
              ]}
              onChange={(_, value) => setStatusFilter(value as ReadinessItemStatus | "ALL")}
              onClear={() => setStatusFilter("ALL")}
            />
          )
        }
        columns={columns}
        data={searchedRows}
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder={say("Search requirement, category, or owner...")}
        emptyMessage={
          search
            ? undefined
            : items.length === 0
              ? say("No readiness checklist copied to this group.")
              : say("No requirements in this status.")
        }
        onRowClick={setSelected}
        getRowId={(item) => item.id}
        resetPageToken={statusFilter}
      />
    </div>
  );
};

export default ReadinessTab;
