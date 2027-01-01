"use client";

import { useTranslations } from "next-intl";
import { useLeadText, type LeadWords } from "../use-lead-text";
import PageHeader from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { toast } from "@/components/ui/toast";
import { colomboDayDiff, type CreateLeadInput } from "@/lib/data/leads/leads";
import { cn } from "@/lib/utils";
import {
  AlertCircle,
  Ban,
  CheckCircle2,
  ChevronDown,
  Copy,
  Download,
  Import,
  MoreVertical,
  Plus,
  Radio,
  TrendingUp,
  UserCheck,
} from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import React, { useMemo, useState } from "react";

import { useFilteredRows } from "@/hooks/use-filtered-rows";
import { FilterMenu } from "@/components/data-table/filter-menu";
import type { FilterOption } from "@/components/data-table/filter-select";
import {
  DataTable,
  type DataTableSort,
} from "@/components/data-table/data-table";
import { KpiCard, KpiRow } from "@/components/data-table/kpi-card";
import SectionHeading from "@/components/shared/section-heading";
import { TONE_TEXT } from "@/lib/ui/tone";
import { SavedViewBar } from "@/components/data-table/saved-view-bar";

import { authoriseLeadExportAction } from "../actions";
import { downloadTextFile, leadsToCsv, timestampedFilename } from "../csv";
import { useLeads } from "../leads-store";
import {
  CONTEXT_MENU_SLOTS,
  LeadActionMenuItems,
} from "../leads-table/lead-action-menu-items";
import {
  buildLeadColumns,
  LEAD_COLUMN_SORT_FIELDS,
  type LeadRowActions,
} from "../leads-table/leads-columns";
import {
  EMPTY_LEAD_FILTERS,
  LEAD_SAVED_VIEWS,
  type LeadFilters,
  type LeadListItem,
  type LeadLostReason,
  type LeadSavedView,
  type LeadStage,
} from "../types";
import {
  ACTIVE_STAGE_ORDER,
  DEFAULT_LEAD_SORT,
  FOLLOW_UP_STATUS_LABELS,
  JOURNEY_TYPE_LABELS,
  SOURCE_LABELS,
  STAGE_LABELS,
  TEMPERATURE_LABELS,
  applySavedView,
  computeLeadKpis,
  formatCurrencyLKR,
  matchesLeadFilters,
  matchesLeadSearch,
  sortLabel,
  sortLeads,
  type LeadSort,
} from "../utils";
import type { QuickFilter } from "../types";
import ImportLeadsDialog from "./import-leads-dialog";
import LeadDrawer from "./lead-drawer";
import LogContactDialog, {
  type LogContactSubmission,
} from "./log-contact-dialog";
import ManageLeadSourcesSheet from "./manage-lead-sources-sheet";
import MarkLostDialog from "./mark-lost-dialog";
import { UserAdd2, PhoneOutgoing } from "reicon-react";
import { UI_ICON, UI_ROW, UI_TEXT } from "@/design-tokens";

function matchesQuickFilter(
  lead: LeadListItem,
  quickFilter: QuickFilter | null,
  nowIso: string,
): boolean {
  switch (quickFilter) {
    case "new":
      return colomboDayDiff(lead.createdAt, nowIso) <= 30;
    case "contacted":
      return lead.stage !== "NEW_LEAD";
    case "overdue":
      return lead.followUpStatus === "OVERDUE";
    case "booked":
      return lead.stage === "BOOKED";
    default:
      return true;
  }
}

/** What a partly successful bulk action left behind, if anything. */
function notChanged(result: { failed?: number; error?: string }, t: LeadWords["t"]): string | undefined {
  return result.failed
    ? t("toast.notChanged", { count: result.failed, reason: result.error ?? t("toast.unknownReason") })
    : undefined;
}

const LeadsList = () => {
  const {
    leads,
    store,
    nowIso,
    currentStaffId,
    can,
    changeStage,
    assignLeads,
    logContact,
    importLeads,
    staffOptions,
  } = useLeads();
  const words = useLeadText();
  const { t, label } = words;
  const tNav = useTranslations("nav");

  const [quickFilter, setQuickFilter] = useState<QuickFilter | null>(null);

  const [importOpen, setImportOpen] = useState(false);
  const [sourcesOpen, setSourcesOpen] = useState(false);
  // Deep link from other modules — e.g. /quotes links to `/leads?open=<id>`
  // to open a lead's drawer directly instead of only landing on the list.
  // Read once, lazily, as the initial value — not in an effect — so this is
  // a plain render-time derivation rather than a synchronised external state.
  const searchParams = useSearchParams();
  // `?view=` opens a saved view, so a Dashboard count lands on the leads it counted.
  const [savedView, setSavedView] = useState<LeadSavedView>(
    () => LEAD_SAVED_VIEWS.find((view) => view === searchParams.get("view")) ?? "All Leads",
  );
  const [openLeadId, setOpenLeadId] = useState<string | null>(() =>
    searchParams.get("open"),
  );
  const [contactLeadId, setContactLeadId] = useState<string | null>(null);
  const [lostLeadIds, setLostLeadIds] = useState<string[] | null>(null);

  /* Options come from the leads actually present, so a city or owner with no
     leads never appears as a dead-end filter. */
  const cityOptions = useMemo<FilterOption[]>(
    () =>
      [...new Set(leads.map((lead) => lead.city))]
        .sort()
        .map((city) => ({ value: city, label: city })),
    [leads],
  );

  const ownerOptions = useMemo<FilterOption[]>(
    () =>
      staffOptions
        .filter((staff) => leads.some((lead) => lead.assignedToId === staff.id))
        .map((staff) => ({ value: staff.id, label: staff.name })),
    [leads, staffOptions],
  );

  const packageOptions = useMemo<FilterOption[]>(
    () =>
      store.packages
        .filter((pkg) => leads.some((lead) => lead.packageId === pkg.id))
        .map((pkg) => ({ value: pkg.id, label: pkg.name })),
    [leads, store.packages],
  );

  /**
   * The saved view and the quick filter both narrow the list from state the
   * hook cannot key its memos on, so they are applied before it sees the
   * rows. See the purity contract in `hooks/use-filtered-rows.ts`.
   */
  const scopedLeads = useMemo(
    () =>
      applySavedView(leads, savedView, currentStaffId, nowIso).filter((lead) =>
        matchesQuickFilter(lead, quickFilter, nowIso),
      ),
    [leads, savedView, quickFilter, currentStaffId, nowIso],
  );

  const list = useFilteredRows<LeadListItem, LeadFilters, LeadSort>({
    rows: scopedLeads,
    emptyFilters: EMPTY_LEAD_FILTERS,
    initialSort: DEFAULT_LEAD_SORT,
    searchPredicate: matchesLeadSearch,
    matches: matchesLeadFilters,
    sortRows: sortLeads,
  });

  const { filters, setFilter, sort, setSort } = list;
  const sorted = list.rows;
  const kpis = useMemo(() => computeLeadKpis(sorted, nowIso), [sorted, nowIso]);

  // Live lookups rather than stored copies: after a mutation the drawer and the
  // dialogs must show the updated lead, not the snapshot they were opened with.
  const openLead = leads.find((lead) => lead.id === openLeadId) ?? null;
  const contactLead = leads.find((lead) => lead.id === contactLeadId) ?? null;
  const lostLeads = lostLeadIds
    ? leads.filter((lead) => lostLeadIds.includes(lead.id))
    : null;

  const filterCount = list.activeFilterCount;

  /* ── Handlers ───────────────────────────────────────────────────────────── */

  const handleQuickFilter = (filter: QuickFilter) =>
    setQuickFilter((current) => (current === filter ? null : filter));

  const handleChangeStage = async (lead: LeadListItem, stage: LeadStage) => {
    if (stage === "LOST") {
      setLostLeadIds([lead.id]);
      return;
    }
    const result = await changeStage([lead.id], stage);
    if (!result.ok) {
      toast.add({ title: t("toast.updateFailed"), description: result.error });
      return;
    }
    toast.add({
      title: t("toast.movedTo", { stage: label(STAGE_LABELS[stage]) }),
      description: `${lead.name} · ${lead.reference}`,
    });
  };

  const handleAssign = async (lead: LeadListItem, staffId: string) => {
    const result = await assignLeads([lead.id], staffId);
    if (!result.ok) {
      toast.add({
        title: t("toast.reassignFailed"),
        description: result.error,
      });
      return;
    }
    toast.add({
      title: t("toast.reassigned"),
      description: `${lead.name} → ${
        staffOptions.find((staff) => staff.id === staffId)?.name ?? label("Unassigned")
      }`,
    });
  };

  const handleLogContact = async (
    lead: LeadListItem,
    submission: LogContactSubmission,
  ) => {
    const result = await logContact({
      leadId: lead.id,
      summary: submission.summary,
      nextFollowUpAt: submission.nextFollowUpAt,
      followUpType: submission.followUpType,
      advanceToStage: submission.advanceToStage,
    });

    if (!result.ok) {
      toast.add({ title: t("toast.contactFailed"), description: result.error });
      return;
    }

    setContactLeadId(null);
    toast.add({
      title: t("toast.contactLogged"),
      description: t(submission.nextFollowUpAt ? "toast.scheduled" : "toast.notScheduled", { name: lead.name }),
    });
  };

  const handleMarkLost = async (
    targets: LeadListItem[],
    reason: LeadLostReason,
    note: string,
  ) => {
    const result = await changeStage(
      targets.map((lead) => lead.id),
      "LOST",
      { lostReason: reason, lostNote: note },
    );

    if (!result.ok) {
      toast.add({ title: t("toast.updateManyFailed"), description: result.error });
      return;
    }

    setLostLeadIds(null);
    toast.add({
      title: t("toast.markedLost", { count: result.changed ?? 0 }),
      description: notChanged(result, t) ?? targets.map((lead) => lead.reference).join(", "),
    });
  };

  const handleImport = async (rows: CreateLeadInput[]) => {
    const result = await importLeads(rows);
    toast.add({
      title: t("toast.imported", { count: result.created }),
      description:
        result.failures.length > 0
          ? t("toast.rowsFailed", { count: result.failures.length })
          : t("toast.allImported"),
    });
  };

  /**
   * Exports exactly what is on screen — the current saved view, filters, search
   * and sort — so the file matches what the operator is looking at rather than
   * the unfiltered set.
   */
  const exportLeads = async () => {
    // The menu item is hidden without the capability; this is the second lock, not the only one.
    if (!can.exportLeads) return;
    if (sorted.length === 0) {
      toast.add({
        title: t("toast.nothingToExport"),
        description: t("toast.noMatch"),
      });
      return;
    }

    // The server records the export and enforces the hourly limit; no file is built if it says no.
    const authorised = await authoriseLeadExportAction({
      rowCount: sorted.length,
      view: String(savedView),
      quickFilter: quickFilter ? String(quickFilter) : null,
    });
    if (!authorised.ok) {
      toast.add({ title: t("toast.exportDenied"), description: authorised.error });
      return;
    }

    downloadTextFile(timestampedFilename("leads"), leadsToCsv(sorted, { includeValue: can.viewPipelineValue }));
    toast.add({
      title: t("toast.exportReady"),
      description: t("toast.exported", { count: sorted.length }),
    });
  };

  const rowActions = useMemo<LeadRowActions>(
    () => ({
      onOpen: (lead) => setOpenLeadId(lead.id),
      onLogContact: (lead) => setContactLeadId(lead.id),
      onChangeStage: handleChangeStage,
      onAssign: handleAssign,
      onMarkLost: (lead) => setLostLeadIds([lead.id]),
    }),
    // `handleChangeStage` and `handleAssign` close over `changeStage` /
    // `assignLeads`, which the store keeps stable across renders.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [changeStage, assignLeads, staffOptions],
  );

  const columns = useMemo(
    () =>
      buildLeadColumns(
        rowActions,
        sort,
        (s) => setSort(s as LeadSort),
        staffOptions,
        can.viewPipelineValue,
        words,
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [rowActions, sort, staffOptions, can.viewPipelineValue, words.locale],
  );

  return (
    <>
      <ImportLeadsDialog
        open={importOpen}
        onOpenChange={setImportOpen}
        existingLeads={leads}
        defaultAssigneeId={currentStaffId}
        defaultAssigneeName={
          staffOptions.find((staff) => staff.id === currentStaffId)?.name ??
          "Staff"
        }
        packages={store.packages}
        staffOptions={staffOptions}
        onImport={handleImport}
      />

      <ManageLeadSourcesSheet
        open={sourcesOpen}
        onOpenChange={setSourcesOpen}
        sources={store.sources}
        onChanged={() => {
          toast.add({ title: t("toast.sourceUpdated") });
        }}
      />

      <LeadDrawer
        lead={openLead}
        onClose={() => setOpenLeadId(null)}
        onChangeStage={handleChangeStage}
        onAssign={handleAssign}
        onLogContact={(lead) => setContactLeadId(lead.id)}
        onMarkLost={(lead) => setLostLeadIds([lead.id])}
      />

      <LogContactDialog
        lead={contactLead}
        onClose={() => setContactLeadId(null)}
        onSubmit={handleLogContact}
      />

      <MarkLostDialog
        leads={lostLeads}
        onClose={() => setLostLeadIds(null)}
        onConfirm={handleMarkLost}
      />

      <div className="mx-auto flex w-full flex-col gap-8 pb-10">
        <PageHeader
          subTitle={t("subtitle")}
          title={t("title")}
          breadcrumb={[
            { title: tNav("Home"), link: "/dashboard" },
            { title: t("title"), link: "/leads" },
          ]}
          action={
            <div className="flex items-center gap-4">
              {can.createLead && (
                <Button render={<Link href="/leads/new" />}>
                  <Plus /> {t("addLead")}
                </Button>
              )}
              <DropdownMenu>
                <DropdownMenuTrigger
                  render={
                    <Button
                      variant="outline_without_border"
                      aria-label={t("moreActions")}
                    >
                      <MoreVertical />
                    </Button>
                  }
                />
                <DropdownMenuContent align="end">
                  {can.createLead && (
                    <DropdownMenuItem onClick={() => setImportOpen(true)}>
                      <Import /> {t("importLeads")}
                    </DropdownMenuItem>
                  )}
                  {can.exportLeads && (
                    <DropdownMenuItem onClick={exportLeads}>
                      <Download /> {t("exportLeads")}
                    </DropdownMenuItem>
                  )}
                  {can.manageSourcesAndAutomation && (
                    <DropdownMenuItem onClick={() => setSourcesOpen(true)}>
                      <Radio /> {t("manageSources")}
                    </DropdownMenuItem>
                  )}
                  <DropdownMenuItem
                    onClick={() => setSavedView("Duplicate Review")}
                  >
                    <Copy /> {t("duplicateQueue")}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          }
        />
        <KpiRow columns={can.viewPipelineValue ? 3 : 4}>
          <KpiCard
            icon={<UserAdd2 className={UI_ICON.mdMuted} />}
            title={t("kpi.new")}
            value={String(kpis.newLeads)}
            desc={
              kpis.newLeadsDeltaPct === null
                ? t("kpi.inView", { count: sorted.length })
                : t("kpi.vsPrevious", { delta: `${kpis.newLeadsDeltaPct >= 0 ? "+" : ""}${kpis.newLeadsDeltaPct}` })
            }
            onSelect={() => handleQuickFilter("new")}
            selected={quickFilter === "new"}
          />
          <KpiCard
            icon={<PhoneOutgoing className={UI_ICON.mdMuted} />}
            title={t("kpi.contacted")}
            value={`${kpis.contacted}/${sorted.length}`}
            desc={t("kpi.contactRate", { rate: kpis.contactRate })}
            onSelect={() => handleQuickFilter("contacted")}
            selected={quickFilter === "contacted"}
          />

          <KpiCard
            icon={
              <AlertCircle
                className={cn(
                  UI_ICON.md,
                  kpis.overdueFollowUps > 0
                    ? TONE_TEXT.danger
                    : "text-muted-foreground",
                )}
              />
            }
            title={t("kpi.overdue")}
            value={String(kpis.overdueFollowUps)}
            desc={
              <span
                className={
                  kpis.overdueFollowUps > 0 ? "text-destructive" : undefined
                }
              >
                {kpis.overdueFollowUps > 0
                  ? kpis.dueToday > 0
                    ? t("kpi.needsActionToday", { count: kpis.dueToday })
                    : t("kpi.needsAction")
                  : kpis.dueToday > 0
                    ? t("kpi.dueToday", { count: kpis.dueToday })
                    : t("kpi.nothingOverdue")}
              </span>
            }
            onSelect={() => handleQuickFilter("overdue")}
            selected={quickFilter === "overdue"}
          />
          <KpiCard
            icon={<CheckCircle2 className={UI_ICON.mdMuted} />}
            title={t("kpi.booked")}
            value={String(kpis.booked)}
            desc={t("kpi.conversion", { rate: kpis.conversionRate })}
            onSelect={() => handleQuickFilter("booked")}
            selected={quickFilter === "booked"}
          />
          {can.viewPipelineValue && (
            <KpiCard
              icon={<TrendingUp className={UI_ICON.mdMuted} />}
              title={t("kpi.pipeline")}
              value={formatCurrencyLKR(kpis.openPipelineLkr)}
              desc={t("kpi.pipelineDesc")}
            />
          )}
        </KpiRow>

        <SavedViewBar
          views={LEAD_SAVED_VIEWS}
          active={savedView}
          onChange={setSavedView}
        />

        <div
          className={cn(
            "transition-opacity duration-150",
            list.isStale && "opacity-60 pointer-events-none",
          )}
        >
          <DataTable<LeadListItem>
            columns={columns}
            data={sorted}
            search={list.search}
            heading={
              <div className="flex justify-between items-end gap-4">
                <SectionHeading title={label(savedView)} />
                <span className={`${UI_TEXT.meta} hidden min-w-fit tabular-nums sm:inline`}>
                  {t("list.counter", { shown: sorted.length, total: leads.length, sort: label(sortLabel(sort)).toLowerCase() })}
                </span>
              </div>
            }
            onSearchChange={list.setSearch}
            searchPlaceholder={t("list.search")}
            onRowClick={(lead) => setOpenLeadId(lead.id)}
            getRowId={(lead) => lead.id}
            enableRowSelection
            rowsAreButtons
            rowAriaLabel={(lead) => t("list.open", { name: lead.name, reference: lead.reference })}
            contextMenuContents={(lead) => (
              <LeadActionMenuItems
                lead={lead}
                actions={rowActions}
                staffOptions={staffOptions}
                slots={CONTEXT_MENU_SLOTS}
              />
            )}
            sort={sort as DataTableSort}
            sortFieldByColumnId={LEAD_COLUMN_SORT_FIELDS}
            // Any change that reshuffles the rows sends the table back to page one.
            resetPageToken={`${savedView}|${quickFilter}|${list.resetPageToken}`}
            emptyMessage={
              list.search
                ? t("list.noSearch", { search: list.search })
                : filterCount > 0 || quickFilter
                  ? t("list.noFilters")
                  : savedView === "All Leads"
                    ? t("list.empty")
                    : t("list.emptyView", { view: label(savedView) })
            }
            toolbar={
              <div className={`${UI_ROW.actions} justify-end`}>
                <FilterMenu<keyof LeadFilters>
                  groups={[
                    {
                      key: "stage",
                      label: t("filters.stage"),
                      value: filters.stage,
                      options: ACTIVE_STAGE_ORDER.concat([
                        "LOST",
                        "POSTPONED",
                        "DUPLICATE",
                        "SPAM",
                      ]).map((stage) => ({
                        value: stage,
                        label: label(STAGE_LABELS[stage]),
                      })),
                    },
                    {
                      key: "journeyType",
                      label: t("filters.journey"),
                      value: filters.journeyType,
                      options: Object.entries(JOURNEY_TYPE_LABELS).map(
                        ([value, name]) => ({ value, label: label(name) }),
                      ),
                    },
                    {
                      key: "packageId",
                      label: t("filters.package"),
                      value: filters.packageId,
                      options: packageOptions,
                    },
                    {
                      key: "followUp",
                      label: t("filters.followUp"),
                      value: filters.followUp,
                      options: Object.entries(FOLLOW_UP_STATUS_LABELS).map(
                        ([value, name]) => ({ value, label: label(name) }),
                      ),
                    },
                    {
                      key: "assignedTo",
                      label: t("filters.owner"),
                      value: filters.assignedTo,
                      options: ownerOptions,
                    },
                    {
                      key: "temperature",
                      label: t("filters.temperature"),
                      value: filters.temperature,
                      options: Object.entries(TEMPERATURE_LABELS).map(
                        ([value, name]) => ({ value, label: label(name) }),
                      ),
                    },
                    {
                      key: "source",
                      label: t("filters.source"),
                      value: filters.source,
                      options: Object.entries(SOURCE_LABELS).map(
                        ([value, name]) => ({ value, label: label(name) }),
                      ),
                    },
                    {
                      key: "city",
                      label: t("filters.city"),
                      value: filters.city,
                      options: cityOptions,
                    },
                  ]}
                  additionalActiveCount={quickFilter ? 1 : 0}
                  onChange={setFilter}
                  onClear={() => {
                    list.clearFilters();
                    setQuickFilter(null);
                  }}
                />
              </div>
            }
            bulkBar={
              can.changeStage || can.assignLeads
                ? (selected, clear) => (
                    <>
                      {can.changeStage && (
                        <DropdownMenu>
                          <DropdownMenuTrigger
                            render={
                              <Button variant="ghost" size="sm">
                                {t("list.moveToStage")} <ChevronDown />
                              </Button>
                            }
                          />
                          <DropdownMenuContent align="start">
                            {ACTIVE_STAGE_ORDER.map((stage) => (
                              <DropdownMenuItem
                                key={stage}
                                onClick={async () => {
                                  const result = await changeStage(
                                    selected.map((lead) => lead.id),
                                    stage,
                                  );
                                  if (!result.ok) {
                                    toast.add({
                                      title: t("toast.moveFailed"),
                                      description: result.error,
                                    });
                                    return;
                                  }
                                  clear();
                                  toast.add({
                                    title: t("toast.movedMany", {
                                      count: t("leadCount", { count: result.changed ?? 0 }),
                                      stage: label(STAGE_LABELS[stage]),
                                    }),
                                    description: notChanged(result, t),
                                  });
                                }}
                              >
                                {label(STAGE_LABELS[stage])}
                              </DropdownMenuItem>
                            ))}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      )}

                      {can.assignLeads && (
                        <DropdownMenu>
                          <DropdownMenuTrigger
                            render={
                              <Button variant="ghost" size="sm">
                                <UserCheck /> {t("list.reassign")} <ChevronDown />
                              </Button>
                            }
                          />
                          <DropdownMenuContent align="start">
                            {staffOptions.map((staff) => (
                              <DropdownMenuItem
                                key={staff.id}
                                onClick={async () => {
                                  const result = await assignLeads(
                                    selected.map((lead) => lead.id),
                                    staff.id,
                                  );
                                  if (!result.ok) {
                                    toast.add({
                                      title: t("toast.reassignManyFailed"),
                                      description: result.error,
                                    });
                                    return;
                                  }
                                  clear();
                                  toast.add({
                                    title: t("toast.reassignedMany", {
                                      count: t("leadCount", { count: result.changed ?? 0 }),
                                      name: staff.name,
                                    }),
                                    description: notChanged(result, t),
                                  });
                                }}
                              >
                                {staff.name}
                              </DropdownMenuItem>
                            ))}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      )}

                      {can.changeStage && (
                        <Button
                          variant="ghost"
                          size="sm"
                          className="text-destructive"
                          onClick={() =>
                            setLostLeadIds(selected.map((lead) => lead.id))
                          }
                        >
                          <Ban /> {t("list.markLost")}
                        </Button>
                      )}
                    </>
                  )
                : undefined
            }
          />
        </div>
      </div>
    </>
  );
};

export default LeadsList;
