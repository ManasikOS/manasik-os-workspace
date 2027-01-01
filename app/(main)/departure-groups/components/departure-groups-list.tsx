"use client";

import { useLocale, useTranslations } from "next-intl";
import { useDataLabel } from "@/lib/i18n/use-data-label";
import PageHeader from "@/components/shared/page-header";
import { useDepartureCapabilities } from "@/app/(main)/departure-groups/capabilities-context";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { toast } from "@/components/ui/toast";
import { type StaffRole } from "@/lib/access/departure-groups-access";
import { cn } from "@/lib/utils";
import { Archive, Download, Import, MoreVertical, Plus } from "lucide-react";
import { useProgressRouter as useRouter } from "@/hooks/use-progress-router";
import { useSearchParams } from "next/navigation";
import React, { useEffect, useMemo, useState } from "react";

import {
  ALL_FILTER,
  useFilteredRows,
  type FilterRecord,
} from "@/hooks/use-filtered-rows";
import { FilterMenu } from "@/components/data-table/filter-menu";
import { SavedViewBar } from "@/components/data-table/saved-view-bar";

import type {
  DepartureGroupListItem,
  DepartureGroupSavedView,
  PackageTemplateOption,
} from "../types";
import {
  type DepartureGroupStatus,
  type GroupJourneyType,
  type GroupReadinessStatus,
  type GroupSalesStatus,
} from "../types";
import {
  DEFAULT_GROUP_SORT,
  GROUP_STATUS_LABELS,
  JOURNEY_TYPE_LABELS,
  READINESS_STATUS_LABELS,
  SALES_STATUS_LABELS,
  applySavedView,
  computeListKpis,
  departureMonthKey,
  departureMonthLabel,
  compareGroups,
  sortLabel,
  type GroupSort,
} from "../utils";
import {
  archiveDepartureGroupAction,
  setGroupLifecycleAction,
} from "../actions";
import {
  downloadBinaryFile,
  downloadTextFile,
  groupsToCsv,
  groupsToMatrix,
  timestampedFilename,
} from "../csv";
import { matrixToXlsx, XLSX_MIME } from "../xlsx";
import { toastSalesClosed } from "./undo-close-sales";
import ConfirmActionDialog, {
  type GroupActionOutcome,
  type PendingGroupAction,
} from "./confirm-action-dialog";
import DepartureGroupsKPI from "./departure-groups-kpi-cards/departure-groups-kpi";

/**
 * These two sheets/dialogs are code-split and only mounted once the user has
 * actually opened them at least once — otherwise every visitor pays for their
 * JS on first paint whether or not they have permission to open them.
 */
const loadArchivedGroupsSheet = () =>
  import("./archived-groups-sheet");
const ArchivedGroupsSheet = lazyDialog(loadArchivedGroupsSheet);
const loadImportGroupsDialog = () =>
  import("./import-groups-dialog");
const ImportGroupsDialog = lazyDialog(loadImportGroupsDialog);
import {
  ATTENTION_COLUMN_SORT_FIELDS,
  buildAttentionColumns,
  buildGroupColumns,
  GROUP_COLUMN_SORT_FIELDS,
} from "./groups-table/groups-columns";
import { DataTable } from "@/components/data-table/data-table";
import {
  GroupActionMenuItems,
  CONTEXT_MENU_SLOTS,
} from "./groups-table/group-action-menu-items";
import SectionHeading from "@/components/shared/section-heading";
import { lazyDialog } from "@/lib/lazy-dialog";
import { restoreScroll, scrollPosition } from "@/lib/restore-scroll";
import { recall, remember, useRemembered } from "@/lib/session-memory";
import { UI_TEXT } from "@/design-tokens";

const ALL = ALL_FILTER;

/** The other saved views are reached through the summary cards. */
const TAB_VIEWS: readonly DepartureGroupSavedView[] = [
  "All Groups",
  "Needs attention",
  "My Assigned Groups",
  "Completed",
];

interface Filters extends FilterRecord {
  groupStatus: string;
  salesStatus: string;
  journeyType: string;
  packageTemplateId: string;
  departureMonth: string;
  readinessRisk: string;
  branch: string;
  guide: string;
}

const EMPTY_FILTERS: Filters = {
  groupStatus: ALL,
  salesStatus: ALL,
  journeyType: ALL,
  packageTemplateId: ALL,
  departureMonth: ALL,
  readinessRisk: ALL,
  branch: ALL,
  guide: ALL,
};

interface DepartureGroupsListProps {
  groups: DepartureGroupListItem[];
  /** Filed-away groups, shown through the "View Archived Groups" sheet. */
  archivedGroups: DepartureGroupListItem[];
  templates: PackageTemplateOption[];
  role: StaffRole;
  /** From `staff_group_assignments`, for the "My Assigned Groups" saved view. */
  assignedGroupIds: string[];
}

const scrollKey = (view: DepartureGroupSavedView) =>
  `departure-groups:scroll:${view}`;
const sortKey = (view: DepartureGroupSavedView) =>
  `departure-groups:sort:${view}`;
const defaultSort = (view: DepartureGroupSavedView): GroupSort =>
  view === "Needs attention"
    ? { field: "attention", direction: "asc" }
    : DEFAULT_GROUP_SORT;

const DepartureGroupsList = ({
  groups,
  archivedGroups,
  templates,
  role,
  assignedGroupIds,
}: DepartureGroupsListProps) => {
  const say = useDataLabel();
  const locale = useLocale();
  const t = useTranslations("groups");
  const router = useRouter();
  const can = useDepartureCapabilities(role);

  const searchParams = useSearchParams();
  const [standardView, setStandardView] =
    useRemembered<DepartureGroupSavedView>("departure-groups:view", "All Groups");
  const savedView = searchParams.get("view") === "needs-attention"
    ? "Needs attention"
    : standardView;
  const [importOpen, setImportOpen] = useState(false);
  const [archivedOpen, setArchivedOpen] = useState(false);
  const [pending, setPending] = useState<PendingGroupAction | null>(null);

  // Mount each code-split sheet/dialog only once it has actually been opened,
  // then keep it mounted (rather than unmount/remount on every close) so its
  // own internal state/animation behaves the same as before.
  const [hasOpenedImport, setHasOpenedImport] = useState(false);
  const [hasOpenedArchived, setHasOpenedArchived] = useState(false);

  /**
   * The saved view is applied before `useFilteredRows` sees the rows, not
   * inside it — it reads `savedView` and `assignedGroupIds`, which the hook
   * cannot key its memos on. See the purity contract in
   * `hooks/use-filtered-rows.ts`.
   */
  const scopedGroups = useMemo(
    () => applySavedView(groups, savedView, assignedGroupIds),
    [groups, savedView, assignedGroupIds],
  );

  const list = useFilteredRows<DepartureGroupListItem, Filters, GroupSort>({
    rows: scopedGroups,
    emptyFilters: EMPTY_FILTERS,
    memoryKey: "departure-groups",
    initialSort:
      recall<GroupSort>(sortKey(savedView)) ?? defaultSort(savedView),
    searchFields: (g) => [
      g.groupName,
      g.groupCode,
      g.packageTemplateName,
      g.packageTemplateCode,
      g.primaryGuideName,
      g.branch,
      JOURNEY_TYPE_LABELS[g.journeyType],
    ],
    matches: (group, f) =>
      (f.groupStatus === ALL ||
        group.groupStatus === (f.groupStatus as DepartureGroupStatus)) &&
      (f.salesStatus === ALL ||
        group.salesStatus === (f.salesStatus as GroupSalesStatus)) &&
      (f.journeyType === ALL ||
        group.journeyType === (f.journeyType as GroupJourneyType)) &&
      (f.packageTemplateId === ALL ||
        group.packageTemplateId === f.packageTemplateId) &&
      (f.departureMonth === ALL ||
        departureMonthKey(group) === f.departureMonth) &&
      (f.readinessRisk === ALL ||
        group.readinessStatus === (f.readinessRisk as GroupReadinessStatus)) &&
      (f.branch === ALL || group.branch === f.branch) &&
      (f.guide === ALL || group.primaryGuideName === f.guide),
    compare: compareGroups,
  });

  const { filters, setFilter, sort, setSort } = list;

  // Coming back from a group: same place on the page, with counts read again
  // because the work done there (or by a colleague) may have changed them.
  useEffect(() => {
    const top = recall<number>(scrollKey(savedView));
    if (top === undefined) return;
    router.refresh();
    restoreScroll(top);
    // Only on arrival: switching views afterwards stays where it is.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* Filter option lists are derived from the data actually in view, so a
     branch or guide with no groups never appears as a dead-end filter. */
  const branchOptions = list.optionsFor((g) => g.branch);
  const guideOptions = list.optionsFor((g) => g.primaryGuideName);
  const templateOptions = list.optionsFor(
    (g) => g.packageTemplateId,
    (_value, g) => g.packageTemplateName,
  );
  const monthOptions = list.optionsFor(departureMonthKey, (key) =>
    departureMonthLabel(key, locale),
  );

  const sorted = list.rows;
  const kpis = useMemo(() => computeListKpis(groups), [groups]);

  const changeView = (view: DepartureGroupSavedView) => {
    if (view === savedView) return;
    const params = new URLSearchParams(searchParams.toString());
    if (view === "Needs attention") {
      params.set("view", "needs-attention");
      setSort(recall<GroupSort>(sortKey(view)) ?? defaultSort(view));
    } else {
      params.delete("view");
      setStandardView(view);
      if (sort.field === "attention") setSort(DEFAULT_GROUP_SORT);
    }
    const query = params.toString();
    window.history.replaceState(null, "", window.location.pathname + (query ? "?" + query : ""));
  };

  /**
   * Exports exactly what is on screen — the current saved view, filters and
   * sort — so the file matches what the operator is looking at rather than the
   * unfiltered set. Nothing leaves the browser; the CSV is built from data the
   * page already holds.
   */
  const exportGroups = (format: "csv" | "xlsx") => {
    if (sorted.length === 0) {
      toast.add({
        title: say("Nothing to export"),
        description: say("No groups match the current filters."),
      });
      return;
    }

    if (format === "xlsx") {
      downloadBinaryFile(
        timestampedFilename("departure-groups", "xlsx"),
        matrixToXlsx(groupsToMatrix(sorted), "Departure Groups"),
        XLSX_MIME,
      );
    } else {
      downloadTextFile(
        timestampedFilename("departure-groups"),
        groupsToCsv(sorted),
      );
    }

    toast.add({
      title: say("Export ready"),
      description: t("exported", { count: sorted.length, format: format === "xlsx" ? say("Excel") : "CSV" }),
    });
  };

  /**
   * Destructive-action confirmations. Archive has its own action; everything
   * else goes through the lifecycle action, which cascades into the group's
   * bookings when cancelling.
   */
  const handleConfirmedAction = async (
    action: PendingGroupAction,
  ): Promise<GroupActionOutcome> => {
    if (action.type === "ARCHIVE") {
      const result = await archiveDepartureGroupAction(action.group.id);
      if (!result.ok) return { ok: false, error: result.error };
      toast.add({
        title: say("Group archived"),
        description: t("movedToArchive", { name: result.groupName }),
      });
      return { ok: true };
    }

    const result = await setGroupLifecycleAction({
      groupId: action.group.id,
      action: action.type === "CLOSE_SALES" ? "CLOSE_SALES" : "CANCEL",
      ...(action.type === "CANCEL"
        ? { reason: action.reason?.trim() || "Departure group cancelled." }
        : {}),
    });

    if (!result.ok) return { ok: false, error: result.error };

    if (action.type === "CLOSE_SALES") {
      toastSalesClosed(action.group.id, result.groupName, say);
      return { ok: true };
    }

    toast.add({
      title: action.type === "CANCEL" ? say("Group cancelled") : say("Sales closed"),
      description:
        action.type === "CANCEL"
          ? t("cancelled", { name: result.groupName, count: result.cancelledBookings ?? 0 })
          : result.groupName,
    });
    return { ok: true };
  };

  const rowActions = useMemo(
    () => ({
      onOpen: (group: DepartureGroupListItem) =>
        router.push(`/departure-groups/${group.id}`),
      onEdit: (group: DepartureGroupListItem) =>
        router.push(`/departure-groups/${group.id}?tab=overview&edit=1`),
      onAddBooking: (group: DepartureGroupListItem) =>
        router.push(`/departure-groups/${group.id}?tab=pilgrims&add=1`),
      onCompareTemplate: (group: DepartureGroupListItem) =>
        router.push(`/departure-groups/${group.id}?tab=overview&compare=1`),
      onCloseSales: (group: DepartureGroupListItem) =>
        setPending({ type: "CLOSE_SALES", group }),
      onCancel: (group: DepartureGroupListItem) =>
        setPending({ type: "CANCEL", group }),
      onArchive: (group: DepartureGroupListItem) =>
        setPending({ type: "ARCHIVE", group }),
    }),
    [router],
  );

  const needsAttention = savedView === "Needs attention";

  const columns = useMemo(
    // `setSort` is `useState`'s setter threaded through the hook, so it is
    // stable — listed only because it now arrives via destructuring, where
    // the lint rule can no longer prove that for itself.
    () =>
      (needsAttention ? buildAttentionColumns : buildGroupColumns)(
        can,
        rowActions,
        sort,
        (s) => {
          remember(sortKey(savedView), s);
          setSort(s as GroupSort);
        },
        { say, t, locale },
      ),
    [needsAttention, savedView, can, rowActions, sort, setSort, say, t, locale],
  );

  return (
    <>
      <ConfirmActionDialog
        pending={pending}
        onClose={() => setPending(null)}
        onConfirmed={handleConfirmedAction}
      />
      {hasOpenedImport && (
        <ImportGroupsDialog
          open={importOpen}
          onOpenChange={setImportOpen}
          templates={templates}
        />
      )}
      {hasOpenedArchived && (
        <ArchivedGroupsSheet
          open={archivedOpen}
          onOpenChange={setArchivedOpen}
          groups={archivedGroups}
          canRestore={can.cancelOrArchiveGroup}
        />
      )}

      <div
        className="mx-auto flex w-full flex-col gap-8 pb-10"
        // Every way of leaving from this list starts with a click in it.
        onClickCapture={() => remember(scrollKey(savedView), scrollPosition())}
      >
        <PageHeader
          subTitle={say("Manage live groups, seats, bookings, and departure readiness.")}
          title={say("Departure Groups")}
          breadcrumb={[
            { title: say("Home"), link: "/dashboard" },
            { title: say("Departure Groups"), link: "/departure-groups" },
          ]}
          action={
            <div className="flex items-center gap-4">
              {can.createGroup && (
                <Button onClick={() => router.push("/departure-groups/new")}>
                  <Plus />{" "}{say("Create Departure Group")}
                </Button>
              )}
              <DropdownMenu>
                <DropdownMenuTrigger
                  render={
                    <Button
                      variant="outline_without_border"
                      aria-label={say("More actions")}
                    >
                      <MoreVertical />
                    </Button>
                  }
                />
                <DropdownMenuContent align="end">
                  {can.createGroup && (
                    <DropdownMenuItem
                      onClick={() => {
                        setHasOpenedImport(true);
                        setImportOpen(true);
                      }}
                    >
                      <Import />{" "}{say("Import Groups")}
                    </DropdownMenuItem>
                  )}
                  {can.exportReports && (
                    <DropdownMenuSub>
                      <DropdownMenuSubTrigger>
                        <Download />{" "}{say("Export Groups")}
                      </DropdownMenuSubTrigger>
                      <DropdownMenuSubContent>
                        <DropdownMenuItem onClick={() => exportGroups("xlsx")}>
                          {say("Excel (.xlsx)")}
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => exportGroups("csv")}>
                          {say("CSV (.csv)")}
                        </DropdownMenuItem>
                      </DropdownMenuSubContent>
                    </DropdownMenuSub>
                  )}
                  <DropdownMenuItem
                    onClick={() => {
                      setHasOpenedArchived(true);
                      setArchivedOpen(true);
                    }}
                  >
                    <Archive />{" "}{say("View Archived Groups")}
                    {archivedGroups.length > 0 && (
                      <span className={`${UI_TEXT.micro} ml-auto tabular-nums px-1.5 py-0.5 rounded-sm bg-muted`}>
                        {archivedGroups.length}
                      </span>
                    )}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          }
        />
        <DepartureGroupsKPI
          kpis={kpis}
          activeView={savedView}
          onSelectView={changeView}
        />
        <SavedViewBar
          // A view picked from a card gets a tab while it is showing.
          views={TAB_VIEWS.includes(savedView) ? TAB_VIEWS : [...TAB_VIEWS, savedView]}
          active={savedView}
          onChange={changeView}
        />

        <div
          className={cn(
            "transition-opacity duration-150",
            list.isStale && "opacity-60 pointer-events-none",
          )}
        >
          <DataTable<DepartureGroupListItem>
            memoryKey={`departure-groups:${savedView}`}
            columns={columns}
            data={sorted}
            search={list.search}
            heading={
              <div className="flex justify-between items-end">
                <SectionHeading title={say(savedView)} />
                <span className={`${UI_TEXT.meta} hidden min-w-fit sm:inline`}>
                  {t("sortedBy", { sort: sortLabel(sort).split(" · ").map((part) => say(part)).join(" · ").toLowerCase() })}
                </span>
              </div>
            }
            onSearchChange={list.setSearch}
            searchPlaceholder="Search group name, code, package, guide, destination..."
            toolbar={
              <FilterMenu<Extract<keyof Filters, string>>
                groups={[
                  {
                    key: "groupStatus",
                    label: say("Group Status"),
                    value: filters.groupStatus,
                    options: Object.entries(GROUP_STATUS_LABELS).map(
                      ([value, name]) => ({ value, label: say(name) }),
                    ),
                  },
                  {
                    key: "salesStatus",
                    label: say("Sales Status"),
                    value: filters.salesStatus,
                    options: Object.entries(SALES_STATUS_LABELS).map(
                      ([value, name]) => ({ value, label: say(name) }),
                    ),
                  },
                  {
                    key: "journeyType",
                    label: say("Journey"),
                    value: filters.journeyType,
                    options: Object.entries(JOURNEY_TYPE_LABELS).map(
                      ([value, name]) => ({ value, label: say(name) }),
                    ),
                  },
                  {
                    key: "packageTemplateId",
                    label: say("Package Template"),
                    value: filters.packageTemplateId,
                    options: templateOptions,
                  },
                  {
                    key: "departureMonth",
                    label: say("Departure Month"),
                    value: filters.departureMonth,
                    options: monthOptions,
                  },
                  {
                    key: "readinessRisk",
                    label: say("Readiness Risk"),
                    value: filters.readinessRisk,
                    options: Object.entries(READINESS_STATUS_LABELS).map(
                      ([value, name]) => ({ value, label: say(name) }),
                    ),
                  },
                  {
                    key: "branch",
                    label: say("Branch"),
                    value: filters.branch,
                    options: branchOptions,
                  },
                  {
                    key: "guide",
                    label: say("Assigned Guide"),
                    value: filters.guide,
                    options: guideOptions,
                  },
                ]}
                onChange={setFilter}
                onClear={list.clearFilters}
              />
            }
            // The queue's two links go to different places; a clickable row would blur them.
            onRowClick={
              needsAttention
                ? undefined
                : (item) => router.push(`/departure-groups/${item.id}`)
            }
            getRowId={(item) => item.id}
            resetPageToken={`${list.resetPageToken}|${savedView}`}
            sort={{ field: sort.field, direction: sort.direction }}
            sortFieldByColumnId={
              needsAttention
                ? ATTENTION_COLUMN_SORT_FIELDS
                : GROUP_COLUMN_SORT_FIELDS
            }
            contextMenuContents={(item) => (
              <GroupActionMenuItems
                group={item}
                can={can}
                actions={rowActions}
                slots={CONTEXT_MENU_SLOTS}
              />
            )}
          />
        </div>
      </div>
    </>
  );
};

export default DepartureGroupsList;
