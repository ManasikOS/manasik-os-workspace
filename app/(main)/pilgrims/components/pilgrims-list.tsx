"use client";

import { useTranslations } from "next-intl";
import { useDataLabel } from "@/lib/i18n/use-data-label";
import PageHeader from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { KpiCard, KpiRow } from "@/components/data-table/kpi-card";
import { SavedViewBar } from "@/components/data-table/saved-view-bar";
import { FilterMenu } from "@/components/data-table/filter-menu";
import { DataTable } from "@/components/data-table/data-table";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { toast } from "@/components/ui/toast";
import {
  DollarSign,
  Download,
  FileWarning,
  Import,
  MoreVertical,
  Plus,
  TicketX,
  Users,
} from "lucide-react";
import { useProgressRouter as useRouter } from "@/hooks/use-progress-router";
import React, { useMemo, useState } from "react";

import { useFilteredRows } from "@/hooks/use-filtered-rows";
import { cn } from "@/lib/utils";
import { TONE_TEXT } from "@/lib/ui/tone";
import { UI_ICON } from "@/design-tokens";

import { computePilgrimKpis } from "@/lib/data/pilgrims/pilgrims";
import { usePilgrims } from "../pilgrims-store";
import {
  EMPTY_PILGRIM_FILTERS,
  PILGRIM_SAVED_VIEWS,
  type PilgrimFilters,
  type PilgrimListItem,
  type PilgrimSavedView,
} from "../types";
import {
  DEFAULT_PILGRIM_SORT,
  FLIGHT_STATUS_LABELS,
  JOURNEY_TYPE_LABELS,
  PAYMENT_STATUS_LABELS,
  ROOM_STATUS_LABELS,
  VISA_STATUS_LABELS,
  applySavedView,
  matchesPilgrimFilters,
  matchesPilgrimSearch,
  sortPilgrims,
  whatsappLink,
  type PilgrimSort,
} from "../utils";
import { sendViaWhatsApp } from "@/lib/inbox/quick-chat/send-via-whatsapp";
import { buildPilgrimColumns } from "../pilgrims-table/pilgrims-columns";
import { downloadTextFile, pilgrimsToCsv, timestampedFilename } from "../csv";
import AddPilgrimDialog from "./add-pilgrim-dialog";
import { sendPaymentReminderAction } from "../actions";
import SectionHeading from "@/components/shared/section-heading";

const PilgrimsList = () => {
  const td = useTranslations("pilgrims");
  const say = useDataLabel();
  const { pilgrims, currentStaffName, can } = usePilgrims();
  const router = useRouter();

  const [savedView, setSavedView] = useState<PilgrimSavedView>(
    "All Active Pilgrims",
  );
  const [quickFilter, setQuickFilter] = useState<
    | "documentsPending"
    | "visaIssues"
    | "paymentAttention"
    | "readyToTravel"
    | null
  >(null);
  const [addOpen, setAddOpen] = useState(false);

  const groupOptions = useMemo(
    () =>
      [...new Map(pilgrims.map((p) => [p.groupId, p.groupName])).entries()].map(
        ([value, label]) => ({ value, label: say(label) }),
      ),
    [pilgrims, say],
  );
  const branchOptions = useMemo(
    () =>
      [...new Set(pilgrims.map((p) => p.branch).filter(Boolean))].map((b) => ({
        value: b,
        label: b,
      })),
    [pilgrims],
  );

  /**
   * The saved view and the quick filter both narrow the list from state the
   * hook cannot key its memos on, so they are applied before it sees the
   * rows. See the purity contract in `hooks/use-filtered-rows.ts`.
   */
  const scopedPilgrims = useMemo(() => {
    const viewed = applySavedView(pilgrims, savedView, currentStaffName);
    return viewed.filter((item) => {
      if (
        quickFilter === "documentsPending" &&
        item.documentsCompleted >= item.documentsRequired
      )
        return false;
      if (
        quickFilter === "visaIssues" &&
        !["REJECTED", "REWORK_REQUIRED"].includes(item.visaStatus)
      )
        return false;
      if (
        quickFilter === "paymentAttention" &&
        item.paymentStatus !== "OVERDUE" &&
        item.outstandingBalance <= 0
      )
        return false;
      if (
        quickFilter === "readyToTravel" &&
        item.journeyStatus !== "READY_TO_TRAVEL"
      )
        return false;
      return true;
    });
  }, [pilgrims, savedView, quickFilter, currentStaffName]);

  const list = useFilteredRows<PilgrimListItem, PilgrimFilters, PilgrimSort>({
    rows: scopedPilgrims,
    emptyFilters: EMPTY_PILGRIM_FILTERS,
    initialSort: DEFAULT_PILGRIM_SORT,
    searchPredicate: matchesPilgrimSearch,
    matches: matchesPilgrimFilters,
    sortRows: sortPilgrims,
  });

  const { filters, setFilter, sort, setSort } = list;
  const sorted = list.rows;
  const kpis = useMemo(() => computePilgrimKpis(sorted), [sorted]);

  const columns = useMemo(
    () =>
      buildPilgrimColumns(sort, (s) => setSort(s as PilgrimSort), {
        onOpen: (item) => router.push(`/pilgrims/${item.pilgrimId}`),
        onSendWhatsapp: (item) =>
          sendViaWhatsApp({
            channel: "WHATSAPP",
            to: item.whatsappNumber,
            contactName: item.fullName,
            fallbackUrl: whatsappLink(item.whatsappNumber),
          }),
        onSendPaymentReminder: async (item) => {
          await sendPaymentReminderAction({
            pilgrimId: item.pilgrimId,
            departureGroupId: item.groupId,
            amountDue: item.outstandingBalance,
          });
          toast.add({
            title: say("Reminder noted. No message was sent."),
            description: td("recordedFor", { name: item.fullName }),
          });
        },
      }, say, td),
    [sort, setSort, router, say, td],
  );

  const exportCsv = () => {
    downloadTextFile(timestampedFilename("pilgrims"), pilgrimsToCsv(sorted));
  };

  return (
    <div className="mx-auto flex w-full flex-col gap-8 pb-10">
      <PageHeader
        breadcrumb={[
          { title: "Home", link: "/dashboard" },
          { title: "Pilgrims", link: "/pilgrims" },
        ]}
        title={say("Pilgrims")}
        subTitle={say("Manage traveller records, documents, visas, payments, and journey readiness.")}
        action={
          <div className="flex items-center gap-3">
            {can.createPilgrim && (
              <Button onClick={() => setAddOpen(true)}>
                <Plus />{" "}{say("Add Pilgrim")}
              </Button>
            )}
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button
                    variant="outline_without_border"
                    size="icon"
                    aria-label={say("More actions")}
                  >
                    <MoreVertical />
                  </Button>
                }
              />
              <DropdownMenuContent align="end">
                <DropdownMenuLabel>{say("More")}</DropdownMenuLabel>
                <DropdownMenuItem onClick={exportCsv}>
                  <Download />{" "}{say("Export CSV")}
                </DropdownMenuItem>
                {can.createPilgrim && (
                  <DropdownMenuItem
                    onClick={() =>
                      toast.add({
                        title: say("Import Pilgrims"),
                        description: say("Coming soon — use Add Pilgrim for now."),
                      })
                    }
                  >
                    <Import />{" "}{say("Import Pilgrims")}
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        }
      />

      <KpiRow>
        <KpiCard
          icon={<Users className={UI_ICON.mdMuted} />}
          title={say("Active Pilgrims")}
          value={String(kpis.activePilgrims)}
          desc={say("Across active Hajj and Umrah groups")}
          onSelect={() => setQuickFilter(null)}
          selected={quickFilter === null}
        />
        <KpiCard
          icon={<FileWarning className={cn(UI_ICON.md, TONE_TEXT.warning)} />}
          title={say("Documents Pending")}
          value={String(kpis.documentsPending)}
          desc={say("Requires action")}
          onSelect={() =>
            setQuickFilter(
              quickFilter === "documentsPending" ? null : "documentsPending",
            )
          }
          selected={quickFilter === "documentsPending"}
        />
        <KpiCard
          title={say("Visa Issues")}
          icon={<TicketX className={cn(UI_ICON.md, TONE_TEXT.danger)} />}
          value={String(kpis.visaIssues)}
          desc={say("Pending, rejected, or rework required")}
          onSelect={() =>
            setQuickFilter(quickFilter === "visaIssues" ? null : "visaIssues")
          }
          selected={quickFilter === "visaIssues"}
        />
        <KpiCard
          title={say("Payment Attention")}
          icon={<DollarSign className={UI_ICON.mdMuted} />}
          value={String(kpis.paymentAttention)}
          desc={say("Overdue or below threshold")}
          onSelect={() =>
            setQuickFilter(
              quickFilter === "paymentAttention" ? null : "paymentAttention",
            )
          }
          selected={quickFilter === "paymentAttention"}
        />
        {/* <KpiCard
          title="Ready to Travel"
          value={String(kpis.readyToTravel)}
          desc={say("Across upcoming groups")}
          onSelect={() =>
            setQuickFilter(
              quickFilter === "readyToTravel" ? null : "readyToTravel",
            )
          }
          selected={quickFilter === "readyToTravel"}
        /> */}
      </KpiRow>

      <SavedViewBar
        views={PILGRIM_SAVED_VIEWS}
        active={savedView}
        onChange={setSavedView}
      />

      <div
        className={cn(
          "transition-opacity duration-150",
          list.isStale && "opacity-60 pointer-events-none",
        )}
      >
        <DataTable<PilgrimListItem>
          columns={columns}
          data={sorted}
          heading={<SectionHeading title={say(savedView)} />}
          search={list.search}
          onSearchChange={list.setSearch}
          searchPlaceholder={say("Search by name, passport number, WhatsApp, email, pilgrim ID…")}
          toolbar={
            <FilterMenu<keyof PilgrimFilters>
              groups={[
                {
                  key: "departureGroupId",
                  label: say("Departure Group"),
                  value: filters.departureGroupId,
                  options: groupOptions,
                },
                {
                  key: "journeyType",
                  label: say("Journey Type"),
                  value: filters.journeyType,
                  options: Object.entries(JOURNEY_TYPE_LABELS).map(
                    ([value, label]) => ({ value, label: say(label) }),
                  ),
                },
                {
                  key: "documentStatus",
                  label: say("Document Status"),
                  value: filters.documentStatus,
                  options: [
                    { value: "COMPLETE", label: say("Complete") },
                    { value: "MISSING", label: say("Missing") },
                  ],
                },
                {
                  key: "visaStatus",
                  label: say("Visa Status"),
                  value: filters.visaStatus,
                  options: Object.entries(VISA_STATUS_LABELS).map(
                    ([value, label]) => ({ value, label: say(label) }),
                  ),
                },
                {
                  key: "paymentStatus",
                  label: say("Payment Status"),
                  value: filters.paymentStatus,
                  options: Object.entries(PAYMENT_STATUS_LABELS).map(
                    ([value, label]) => ({ value, label: say(label) }),
                  ),
                },
                {
                  key: "readiness",
                  label: say("Readiness"),
                  value: filters.readiness,
                  options: [
                    { value: "READY", label: say("Ready") },
                    { value: "AT_RISK", label: say("At Risk") },
                    { value: "BLOCKED", label: say("Blocked") },
                  ],
                },
                {
                  key: "roomAssignment",
                  label: say("Room Assignment"),
                  value: filters.roomAssignment,
                  options: Object.entries(ROOM_STATUS_LABELS).map(
                    ([value, label]) => ({ value, label: say(label) }),
                  ),
                },
                {
                  key: "flightStatus",
                  label: say("Flight/Ticket Status"),
                  value: filters.flightStatus,
                  options: Object.entries(FLIGHT_STATUS_LABELS).map(
                    ([value, label]) => ({ value, label: say(label) }),
                  ),
                },
                {
                  key: "branch",
                  label: say("Branch"),
                  value: filters.branch,
                  options: branchOptions,
                },
              ]}
              onChange={setFilter}
              onClear={list.clearFilters}
            />
          }
          onRowClick={(item) => router.push(`/pilgrims/${item.pilgrimId}`)}
          getRowId={(item) => item.journeyId}
          resetPageToken={`${savedView}-${quickFilter}-${list.resetPageToken}`}
          sort={{ field: sort.field, direction: sort.direction }}
          sortFieldByColumnId={{
            pilgrim: "fullName",
            departureGroup: "departureDate",
            documents: "documentPercent",
            payments: "outstandingBalance",
          }}
        />
      </div>
      <AddPilgrimDialog open={addOpen} onClose={() => setAddOpen(false)} />
    </div>
  );
};

export default PilgrimsList;
