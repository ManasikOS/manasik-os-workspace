"use client";

import PageHeader from "@/components/shared/page-header";
import SectionHeading from "@/components/shared/section-heading";
import { DataTable } from "@/components/data-table/data-table";
import { Button } from "@/components/ui/button";
import { FilterMenu, type FilterMenuGroup } from "@/components/data-table/filter-menu";
import { SavedViewBar } from "@/components/data-table/saved-view-bar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { toast } from "@/components/ui/toast";
import {
  Check,
  ChevronDown,
  Download,
  MessageSquarePlus,
  MoreVertical,
  Settings,
  Upload,
} from "lucide-react";
import React, { useMemo, useState } from "react";

import { useFilteredRows } from "@/hooks/use-filtered-rows";
import { cn } from "@/lib/utils";

import {
  computeDocumentKpis,
  computeGroupDocumentBoards,
  deriveCriticalAlerts,
  scoreDocument,
} from "@/lib/data/documents/documents";

import { useDocuments } from "../documents-store";
import {
  DOCUMENT_QUEUES,
  DOCUMENT_SAVED_VIEWS,
  EMPTY_DOCUMENT_FILTERS,
  type CriticalAlert,
  type DocumentFilters,
  type DocumentListItem,
  type DocumentQueue,
  type DocumentSavedView,
} from "../types";
import {
  DEFAULT_DOCUMENT_SORT,
  DOCUMENT_TYPE_OPTIONS,
  applySavedView,
  matchesDocumentFilters,
  matchesDocumentSearch,
  matchesQueue,
  whatsappLink,
  type DocumentSort,
} from "../utils";
import { sendViaWhatsApp } from "@/lib/inbox/quick-chat/send-via-whatsapp";
import {
  PILGRIM_COLUMN_SORT_FIELDS,
  buildPilgrimColumns,
} from "../documents-table/documents-columns";
import {
  groupByPilgrim,
  matchPilgrims,
  sortPilgrims,
  type PilgrimDocumentsRow,
} from "../pilgrim-rows";
import {
  documentsToChecklistCsv,
  documentsToVisaPackCsv,
  downloadTextFile,
  timestampedFilename,
} from "../csv";
import AgentSettingsSheet from "./agent-settings-sheet";
import BulkActionsBar from "./bulk-actions-bar";
import CriticalAlerts from "./critical-alerts";
import DocumentsMetrics from "./documents-metrics";
import GroupBoard from "./group-board";
import PilgrimDocumentsSheet from "./pilgrim-documents-sheet";
import RequestDocumentsSheet from "./request-documents-sheet";
import UploadDocumentDialog from "./upload-document-dialog";

const DocumentsList = () => {
  const { documents, nowIso, currentStaffName, can, aiConfigured } =
    useDocuments();

  const [queue, setQueue] = useState<DocumentQueue>("All Documents");
  const [savedView, setSavedView] = useState<DocumentSavedView>("All");

  const [openPilgrimId, setOpenPilgrimId] = useState<string | null>(null);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploadTarget, setUploadTarget] = useState<DocumentListItem | null>(
    null,
  );
  const [requestOpen, setRequestOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const groupOptions = useMemo(
    () =>
      [
        ...new Map(documents.map((d) => [d.groupId, d.groupName])).entries(),
      ].map(([value, label]) => ({ value, label })),
    [documents],
  );
  const branchOptions = useMemo(
    () =>
      [...new Set(documents.map((d) => d.branch).filter(Boolean))].map((b) => ({
        value: b,
        label: b,
      })),
    [documents],
  );
  const assigneeOptions = useMemo(
    () =>
      [
        ...new Set(
          documents
            .map((d) => d.assignedToName)
            .filter((n): n is string => !!n),
        ),
      ].map((n) => ({
        value: n,
        label: n,
      })),
    [documents],
  );

  const scored = useMemo(
    () => documents.map((d) => ({ ...d, priorityScore: scoreDocument(d) })),
    [documents],
  );

  /**
   * The saved view and the queue both narrow the list from state the hook
   * cannot key its memos on, so they are applied before it sees the rows.
   * See the purity contract in `hooks/use-filtered-rows.ts`.
   */
  const scopedDocuments = useMemo(
    () =>
      applySavedView(scored, savedView, currentStaffName).filter((item) =>
        matchesQueue(item, queue),
      ),
    [scored, savedView, queue, currentStaffName],
  );

  const list = useFilteredRows<DocumentListItem, DocumentFilters, DocumentSort>({
    rows: scopedDocuments,
    emptyFilters: EMPTY_DOCUMENT_FILTERS,
    initialSort: DEFAULT_DOCUMENT_SORT,
    searchPredicate: matchesDocumentSearch,
    matches: matchesDocumentFilters,
  });

  const { filters, setFilter, sort, setSort } = list;
  const pilgrims = useMemo(() => groupByPilgrim(documents), [documents]);
  const rows = useMemo(
    () => sortPilgrims(matchPilgrims(pilgrims, list.rows), sort),
    [pilgrims, list.rows, sort],
  );
  // Exports take what matched, pilgrim by pilgrim in the order on screen.
  const matching = useMemo(() => rows.flatMap((row) => row.matched), [rows]);
  // Looked up in every pilgrim, so the sheet stays open when a review takes them out of the queue.
  const openPilgrim = pilgrims.find((p) => p.pilgrimId === openPilgrimId) ?? null;

  const sendWhatsapp = (pilgrim: PilgrimDocumentsRow) =>
    sendViaWhatsApp({
      channel: "WHATSAPP",
      to: pilgrim.whatsappNumber,
      contactName: pilgrim.fullName,
      fallbackUrl: whatsappLink(pilgrim.whatsappNumber),
    });
  const kpis = useMemo(() => computeDocumentKpis(scored), [scored]);
  const alerts = useMemo(() => deriveCriticalAlerts(scored), [scored]);
  const groupBoards = useMemo(
    () => computeGroupDocumentBoards(scored),
    [scored],
  );

  const columns = useMemo(
    () =>
      buildPilgrimColumns(sort, (s) => setSort(s as DocumentSort), nowIso, {
        onOpen: (pilgrim) => setOpenPilgrimId(pilgrim.pilgrimId),
        onSendWhatsapp: sendWhatsapp,
      }),
    [sort, setSort, nowIso],
  );

  const filterGroups: FilterMenuGroup<keyof DocumentFilters>[] = [
    { key: "groupId", label: "Departure Group", value: filters.groupId, options: groupOptions },
    { key: "documentType", label: "Document Type", value: filters.documentType, options: DOCUMENT_TYPE_OPTIONS },
    {
      key: "status",
      label: "Document Status",
      value: filters.status,
      options: [
        { value: "NOT_SUBMITTED", label: "Missing" },
        { value: "SUBMITTED", label: "Submitted" },
        { value: "VERIFIED", label: "Verified" },
        { value: "REJECTED", label: "Rejected" },
        { value: "NOT_APPLICABLE", label: "Not Required" },
      ],
    },
    {
      key: "aiFinding",
      label: "AI Finding",
      value: filters.aiFinding,
      options: [
        { value: "PASS", label: "Pass" },
        { value: "WARNING", label: "Warning" },
        { value: "BLOCKED", label: "Blocked" },
      ],
    },
    { key: "assignedTo", label: "Assigned Reviewer", value: filters.assignedTo, options: assigneeOptions },
    { key: "branch", label: "Branch", value: filters.branch, options: branchOptions },
  ];

  const openAlert = (alert: CriticalAlert) => {
    setQueue((alert.queue as DocumentQueue) ?? "All Documents");
    if (alert.groupId) setFilter("groupId", alert.groupId);
    if (alert.documentType) setFilter("documentType", alert.documentType);
  };

  const openGroup = (groupId: string) => {
    setFilter("groupId", groupId);
    setQueue("All Documents");
  };

  const exportChecklist = () => {
    downloadTextFile(
      timestampedFilename("document-checklist"),
      documentsToChecklistCsv(matching),
    );
    toast.add({
      title: "Export ready",
      description: `${matching.length} document(s) exported.`,
    });
  };
  const exportVisaPack = () => {
    downloadTextFile(
      timestampedFilename("visa-submission-pack"),
      documentsToVisaPackCsv(matching),
    );
    toast.add({ title: "Visa pack exported" });
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        breadcrumb={[
          { title: "Home", link: "/dashboard" },
          { title: "Operations", link: "/documents" },
          { title: "Documents", link: "/documents" },
        ]}
        title="Documents"
        subTitle="Review, verify, and resolve pilgrim document requirements across all groups."
        action={
          <div className="flex items-center gap-2">
            {can.uploadOnBehalf ? (
              <Button
                onClick={() => {
                  setUploadTarget(null);
                  setUploadOpen(true);
                }}
              >
                <Upload /> Upload Document
              </Button>
            ) : (
              can.sendReminders && (
                <Button onClick={() => setRequestOpen(true)}>
                  <MessageSquarePlus /> Request Documents
                </Button>
              )
            )}
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button variant="outline_without_border" aria-label="More actions">
                    <MoreVertical />
                  </Button>
                }
              />
              <DropdownMenuContent align="end" className="min-w-60">
                <DropdownMenuLabel>More</DropdownMenuLabel>
                {can.uploadOnBehalf && can.sendReminders && (
                  <DropdownMenuItem onClick={() => setRequestOpen(true)}>
                    <MessageSquarePlus /> Request Documents
                  </DropdownMenuItem>
                )}
                {can.manageAgentSettings && (
                  <DropdownMenuItem onClick={() => setSettingsOpen(true)}>
                    <Settings /> Copilot Settings
                  </DropdownMenuItem>
                )}
                {can.exportChecklist && (
                  <DropdownMenuItem onClick={exportChecklist}>
                    <Download /> Export Document Checklist
                  </DropdownMenuItem>
                )}
                {can.exportVisaPack && (
                  <DropdownMenuItem onClick={exportVisaPack}>
                    <Download /> Export Visa Submission Pack
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        }
      />

      <DocumentsMetrics
        kpis={kpis}
        activeQueue={queue}
        onQueueChange={setQueue}
        readOnly={can.readOnly}
      />

      <CriticalAlerts alerts={alerts} onOpen={openAlert} />

      <div className="">
        <div className="flex flex-col gap-4 min-w-0">
          <SavedViewBar
            views={DOCUMENT_QUEUES}
            active={queue}
            onChange={setQueue}
          />

          {queue === "By Group" ? (
            <GroupBoard boards={groupBoards} onOpenGroup={openGroup} />
          ) : (
            <div className={cn("transition-opacity duration-150", list.isStale && "opacity-60 pointer-events-none")}>
            <DataTable
              heading={<SectionHeading title="Pilgrim Documents" />}
              searchPlaceholder="Search pilgrim, passport, booking, or group…"
              getRowId={(row) => row.pilgrimId}
              rowsAreButtons
              rowAriaLabel={(row) => `Documents for ${row.fullName}`}
              enableRowSelection={can.bulkActions}
              columns={columns}
              data={rows}
              search={list.search}
              onSearchChange={list.setSearch}
              onRowClick={(row) => setOpenPilgrimId(row.pilgrimId)}
              toolbar={
                <div className="flex items-center gap-2">
                  <DropdownMenu>
                    <DropdownMenuTrigger
                      render={
                        <Button
                          variant="outline"
                          className={cn("h-10 gap-2 bg-background shadow-xs", savedView !== "All" && "text-primary")}
                        >
                          {savedView === "All" ? "Views" : savedView} <ChevronDown />
                        </Button>
                      }
                    />
                    <DropdownMenuContent align="end" className="min-w-56">
                      {DOCUMENT_SAVED_VIEWS.map((view) => (
                        <DropdownMenuItem key={view} onClick={() => setSavedView(view)}>
                          <span className="flex-1">{view === "All" ? "All documents" : view}</span>
                          <Check className={cn("size-4", savedView !== view && "invisible")} />
                        </DropdownMenuItem>
                      ))}
                    </DropdownMenuContent>
                  </DropdownMenu>
                  {!can.readOnly && (
                    <FilterMenu<keyof DocumentFilters>
                      groups={filterGroups}
                      onChange={setFilter}
                      onClear={list.clearFilters}
                    />
                  )}
                </div>
              }
              resetPageToken={`${queue}-${savedView}-${list.resetPageToken}`}
              sort={{ field: sort.field, direction: sort.direction }}
              sortFieldByColumnId={PILGRIM_COLUMN_SORT_FIELDS}
              bulkBar={
                can.bulkActions
                  ? (selected, clear) => (
                      <BulkActionsBar
                        selected={selected.flatMap((row) => row.matched)}
                        clear={clear}
                        can={can}
                      />
                    )
                  : undefined
              }
            />
            </div>
          )}
        </div>

        {/* <div className="hidden xl:block">
          <AiAgentPanel
            documents={documents}
            aiConfigured={aiConfigured}
            canRunScan={can.runAiScan}
            onOpenAiQueue={() => setQueue("AI Flagged")}
            onOpenSettings={() => setSettingsOpen(true)}
          />
        </div> */}
      </div>

      <PilgrimDocumentsSheet
        pilgrim={openPilgrim}
        onClose={() => setOpenPilgrimId(null)}
        onSendWhatsapp={sendWhatsapp}
      />
      <UploadDocumentDialog
        documents={documents}
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        preselected={uploadTarget}
      />
      <RequestDocumentsSheet
        documents={documents}
        open={requestOpen}
        onClose={() => setRequestOpen(false)}
      />
      <AgentSettingsSheet
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        aiConfigured={aiConfigured}
      />
    </div>
  );
};

export default DocumentsList;
