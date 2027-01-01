"use client";

import PageHeader from "@/components/shared/page-header";
import {
  Tabs,
  TabsList,
  TabsTrigger,
} from "@/components/animate-ui/components/animate/tabs";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { toast } from "@/components/ui/toast";
import { canOpenOperationsTab } from "@/lib/access/operations-access";
import { TONE_CLASS } from "@/lib/ui/tone";
import { cn } from "@/lib/utils";
import { Download, MoreVertical, Plus, Sparkles } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import React, { useCallback, useEffect, useMemo, useState } from "react";

import {
  computeOperationsKpis,
  deriveOperationsAlerts,
} from "@/lib/data/operations/operations";

import { useOperations } from "../operations-store";
import { OPERATIONS_TABS, type OperationsTabId } from "../types";
import {
  operationsWorkspaceHref,
  resolveOperationsWorkspaceTab,
  resolveOperationsWorkspaceView,
  type OperationsWorkspaceSearchParams,
} from "../operations-workspace-navigation";
import {
  operationsSnapshotToReportCsv,
  downloadTextFile,
  timestampedFilename,
} from "../csv";
import OperationsMetrics from "./operations-metrics";
import OperationsAlerts from "./operations-alerts";
import CreateTaskDialog from "./create-task-dialog";
import AddSupplierBookingDialog from "./add-supplier-booking-dialog";
import OverviewTab from "./tabs/overview-tab";
import TasksTab from "./tabs/tasks-tab";
import SupplierConfirmationsTab from "./tabs/supplier-confirmations-tab";
import FlightsTab from "./tabs/flights-tab";
import SupportCasesQueue from "./tabs/support-cases-tab";
import AccommodationRoomingTab from "./tabs/accommodation-rooming-tab";
import TransportTab from "./tabs/transport-tab";
import GuidesBriefingsTab from "./tabs/guides-briefings-tab";
import GroupReadinessTab from "./tabs/group-readiness-tab";
import ActivityTab from "./tabs/activity-tab";
import InTripTab from "./tabs/in-trip-tab";
import { UnacknowledgedOperationsHandoffs } from "./unacknowledged-handoffs";
import { UI_ROW, UI_TEXT } from "@/design-tokens";

/**
 * Every tab reads the snapshot already on screen, so switching only rewrites the URL.
 * A router navigation would rebuild the whole snapshot on the server first.
 * (`useSearchParams` follows the native History API.)
 */
function showTab(tab: OperationsTabId) {
  const href = operationsWorkspaceHref(tab);
  // A new history entry per tab, so Back returns to the one before.
  if (href !== window.location.pathname + window.location.search) window.history.pushState(null, "", href);
}

const OperationsControlCenter = () => {
  const { snapshot, can, handoffs, supportCases, canManageSupportCases, copilot } = useOperations();
  const pendingApprovals = copilot?.groups.reduce((sum, g) => sum + g.pendingApprovals, 0) ?? 0;

  const router = useRouter();
  const searchParams = useSearchParams();
  const query = useMemo(() => {
    const collected: OperationsWorkspaceSearchParams = {};
    for (const key of new Set(searchParams.keys())) {
      const values = searchParams.getAll(key);
      collected[key] = values.length > 1 ? values : values[0];
    }
    return collected;
  }, [searchParams]);
  const requestedTab = resolveOperationsWorkspaceTab(query);
  const view = resolveOperationsWorkspaceView(requestedTab, query);
  // A viewer without support access never receives the cases, so a shared
  // `?tab=support` link lands them on Overview rather than an empty tab.
  const hasSupportCases = supportCases !== null;
  const visibleTabs = OPERATIONS_TABS.filter(
    (entry) => canOpenOperationsTab(can, entry.id) && (entry.id !== "support" || hasSupportCases),
  );
  const tab: OperationsTabId = visibleTabs.some((entry) => entry.id === requestedTab)
    ? requestedTab
    : "overview";
  const [pendingFilter, setPendingFilter] = useState<string | null>(null);
  const [createTaskOpen, setCreateTaskOpen] = useState(false);
  const [addSupplierOpen, setAddSupplierOpen] = useState(false);

  // A jump's filter applies to that jump only, not to a later Back or Forward.
  useEffect(() => {
    const forget = () => setPendingFilter(null);
    window.addEventListener("popstate", forget);
    return () => window.removeEventListener("popstate", forget);
  }, []);

  const canOpen = (next: OperationsTabId) => visibleTabs.some((entry) => entry.id === next);

  const goToTab = useCallback(
    (next: OperationsTabId, filter?: string) => {
      showTab(next);
      setPendingFilter(filter ?? null);
      if (typeof window !== "undefined")
        window.scrollTo({ top: 0, behavior: "smooth" });
    },
    [],
  );

  const kpis = useMemo(() => computeOperationsKpis(snapshot), [snapshot]);
  const alerts = useMemo(
    () => deriveOperationsAlerts(snapshot.groups),
    [snapshot.groups],
  );

  const exportReport = () => {
    downloadTextFile(
      timestampedFilename("operations-report"),
      operationsSnapshotToReportCsv(snapshot),
    );
    toast.add({
      title: "Operations report exported",
      description: `${snapshot.groups.length} group(s) included.`,
    });
  };

  const renderTab = () => {
    switch (tab) {
      case "overview":
        return <OverviewTab onNavigate={goToTab} />;
      case "in-trip":
        return <InTripTab />;
      case "tasks":
        return (
          <TasksTab
            initialView={pendingFilter ?? (typeof query.saved === "string" ? query.saved : null)}
            onConsumeFilter={() => setPendingFilter(null)}
          />
        );
      case "suppliers":
        return <SupplierConfirmationsTab />;
      case "flights":
        return <FlightsTab initialView={pendingFilter} />;
      case "accommodation":
        return <AccommodationRoomingTab view={view} initialRooming={pendingFilter} />;
      case "transport":
        return <TransportTab initialView={pendingFilter} />;
      case "support":
        return supportCases ? (
          <SupportCasesQueue requests={supportCases} canManage={canManageSupportCases} initialPriority={pendingFilter} />
        ) : null;
      case "guides":
        return <GuidesBriefingsTab />;
      case "readiness":
        return <GroupReadinessTab />;
      case "activity":
        return <ActivityTab />;
      default:
        return null;
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        breadcrumb={[
          { title: "Home", link: "/dashboard" },
          { title: "Operations", link: "/operations" },
        ]}
        title="Operations Control Center"
        subTitle="Track supplier confirmations, travel readiness, staff tasks, and critical group risks."
        action={
          <div className={UI_ROW.default}>
            {can.createTask ? (
              <Button onClick={() => setCreateTaskOpen(true)}>
                <Plus /> Create Task
              </Button>
            ) : (
              can.addSupplierBooking && (
                <Button onClick={() => setAddSupplierOpen(true)}>
                  <Plus /> Add Supplier Booking
                </Button>
              )
            )}
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button
                    variant="outline_without_border"
                    className="relative"
                    aria-label={pendingApprovals > 0 ? `More actions, ${pendingApprovals} AI approvals waiting` : "More actions"}
                  >
                    <MoreVertical />
                    {pendingApprovals > 0 && (
                      <span aria-hidden className="absolute top-1.5 right-1.5 size-2 rounded-full bg-primary-solid" />
                    )}
                  </Button>
                }
              />
              <DropdownMenuContent align="end" className="min-w-60">
                <DropdownMenuLabel>More</DropdownMenuLabel>
                <DropdownMenuItem render={<Link href="/operations/approvals" />}>
                  <Sparkles /> AI Approvals
                  {pendingApprovals > 0 && (
                    <span className="ml-auto rounded-full bg-primary-solid px-1.5 text-[11px] font-semibold tabular-nums text-white">
                      {pendingApprovals}
                    </span>
                  )}
                </DropdownMenuItem>
                {can.createTask && can.addSupplierBooking && (
                  <DropdownMenuItem onClick={() => setAddSupplierOpen(true)}>
                    <Plus /> Add Supplier Booking
                  </DropdownMenuItem>
                )}
                {can.exportOperationsReport && (
                  <DropdownMenuItem onClick={exportReport}>
                    <Download /> Export Operations Report
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        }
      />

      {/* The summary belongs to Overview; on a queue tab the work starts right under the header. */}
      {tab === "overview" && (
        <OperationsMetrics kpis={kpis} activeGroupCount={snapshot.groups.length} readOnly={can.readOnly} canOpen={canOpen} onOpen={goToTab} />
      )}
      {snapshot.loadWarnings.length > 0 && (
        <div role="alert" className={cn("flex flex-wrap items-center justify-between gap-3 rounded-md p-3", TONE_CLASS.warning)}>
          <p className={UI_TEXT.body}>
            Could not load: {snapshot.loadWarnings.join(", ")}. These lists are unavailable, not empty.
          </p>
          <Button variant="outline_without_border" size="sm" onClick={() => router.refresh()}>
            Retry
          </Button>
        </div>
      )}
      {tab === "overview" && (
        <>
          <OperationsAlerts alerts={alerts} />
          <UnacknowledgedOperationsHandoffs handoffs={handoffs} canAcknowledge={can.acknowledgeInboxHandoff} />
        </>
      )}

      <div className={cn(tab === "overview" && "mt-2")}>
        <Tabs
          value={tab}
          onValueChange={(next) => {
            showTab(next as OperationsTabId);
            setPendingFilter(null);
          }}
        >
          <TabsList>
            {visibleTabs.map((entry) => (
              <TabsTrigger key={entry.id} value={entry.id}>
                {entry.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>

        <div className="min-h-100 mt-5">{renderTab()}</div>
      </div>

      {can.createTask && (
        <CreateTaskDialog
          open={createTaskOpen}
          onClose={() => setCreateTaskOpen(false)}
        />
      )}
      {can.addSupplierBooking && (
        <AddSupplierBookingDialog
          open={addSupplierOpen}
          onClose={() => setAddSupplierOpen(false)}
        />
      )}
    </div>
  );
};

export default OperationsControlCenter;
