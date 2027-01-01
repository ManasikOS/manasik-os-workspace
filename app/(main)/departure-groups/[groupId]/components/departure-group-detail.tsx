"use client";

import { useLocale } from "next-intl";
import { useTranslations } from "next-intl";
import { useDataLabel } from "@/lib/i18n/use-data-label";
import { toastSalesClosed } from "../../components/undo-close-sales";
import type { GroupFinancialSafety } from "@/lib/data/finance/group-safety";
import PageHeader from "@/components/shared/page-header";
import { useDepartureCapabilities } from "@/app/(main)/departure-groups/capabilities-context";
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
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { toast } from "@/components/ui/toast";
import { capabilitiesForVault } from "@/lib/access/vault-access";
import { type StaffRole } from "@/lib/access/departure-groups-access";
import {
  Archive,
  Ban,
  CalendarDays,
  CheckCheck,
  FileText,
  GitCompare,
  Map as MapIcon,
  Lock,
  LockOpen,
  MoreVertical,
  Pencil,
  PlaneLanding,
  PlaneTakeoff,
  Plus,
  ShieldCheck,
  Users,
} from "lucide-react";
import { useProgressRouter as useRouter } from "@/hooks/use-progress-router";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import React, { useCallback, useState } from "react";

import { cn } from "@/lib/utils";
import { TONE_STAT_CARD, TONE_TEXT } from "@/lib/ui/tone";
import { DepartureNotRecordedBadge } from "../../components/status-badges";
import ConfirmActionDialog, {
  type GroupActionOutcome,
  type PendingGroupAction,
} from "../../components/confirm-action-dialog";
import {
  GroupStatusBadge,
  JourneyTypeBadge,
  ReadinessStatusBadge,
  SalesStatusBadge,
} from "../../components/status-badges";
import {
  DEPARTURE_GROUP_TABS,
  type DepartureGroupDetail,
  type DepartureGroupTabId,
  type MoveTargetGroupOption,
  SeatHoldSweepStatus,
} from "../../types";
import { departureCountdown, formatDate, formatDateTime } from "../../utils";
import { findDepartureBlocker } from "../../attention";
import { proposalsByBlocker } from "../../queue-proposals";
import {
  archiveDepartureGroupAction,
  setGroupLifecycleAction,
} from "../../actions";
import { createDepartureGroupBrochureAction } from "../brochure-actions";
import OverviewTab from "./tabs/overview-tab";
import { restoreScroll, scrollPosition } from "@/lib/restore-scroll";
import { recall, remember } from "@/lib/session-memory";
import {
  bookingIntake,
  departureNotRecorded,
  hasDeparted,
} from "../../booking-intake";
import BookingIssueStrip from "./booking-issue-strip";
import MountWhenOpened from "../../components/mount-when-opened";
import type { GroupAgentPanel } from "@/lib/data/departure-groups/departure-groups-agent";
import { Card } from "@/components/ui/card";
import { lazyDialog } from "@/lib/lazy-dialog";
import { UI_ICON, UI_ROW, UI_TEXT } from "@/design-tokens";

// Only one tab is ever mounted, so each one (with its dialogs and drawers) is downloaded when first
// opened. Overview stays in the page's own bundle: it is where the page lands.
function LoadingText() {
  const say = useDataLabel();
  return <p className={UI_TEXT.bodyMuted}>{say("Loading…")}</p>;
}

const tabLoading = () => (
  <LoadingText />
);
const ActivityTab = dynamic(() => import("./tabs/activity-tab"), {
  loading: tabLoading,
});
const AgentTab = dynamic(() => import("./tabs/agent-tab"), {
  loading: tabLoading,
});
const DocumentsVisaTab = dynamic(() => import("./tabs/documents-visa-tab"), {
  loading: tabLoading,
});
const FlightsTab = dynamic(() => import("./tabs/flights-tab"), {
  loading: tabLoading,
});
const GuideOperationsTab = dynamic(
  () => import("./tabs/guide-operations-tab"),
  { loading: tabLoading },
);
const HotelsRoomsTab = dynamic(() => import("./tabs/hotels-rooms-tab"), {
  loading: tabLoading,
});
const PaymentsTab = dynamic(() => import("./tabs/payments-tab"), {
  loading: tabLoading,
});
const PilgrimsBookingsTab = dynamic(
  () => import("./tabs/pilgrims-bookings-tab"),
  { loading: tabLoading },
);
const ReadinessTab = dynamic(() => import("./tabs/readiness-tab"), {
  loading: tabLoading,
});
const TransportTab = dynamic(() => import("./tabs/transport-tab"), {
  loading: tabLoading,
});

const loadAddBookingSheet = () =>
  import("../../components/add-booking-sheet");
const AddBookingSheet = lazyDialog(loadAddBookingSheet);
const loadEditGroupDetailsSheet = () =>
  import("./edit-group-details-sheet");
const EditGroupDetailsSheet = lazyDialog(loadEditGroupDetailsSheet);
const loadTemplateComparisonDialog = () =>
  import("./template-comparison-dialog");
const TemplateComparisonDialog = lazyDialog(loadTemplateComparisonDialog);

interface DepartureGroupDetailViewProps {
  detail: DepartureGroupDetail;
  role: StaffRole;
  /** Groups a booking can be moved into. Empty for roles that cannot move one. */
  moveTargets: MoveTargetGroupOption[];
  /** Branch choices for the edit sheet. */
  branches: string[];
  /** Departure Operations Agent state/findings/proposals for this group. */
  agentPanel: GroupAgentPanel;
  seatHoldSweep: SeatHoldSweepStatus;
  financialSafety: GroupFinancialSafety | null;
  visibleTabs: DepartureGroupTabId[];
  initialTab: DepartureGroupTabId;
  /** Open the Add Booking sheet on mount (from the list's `?add=1` deep link). */
  initialAddBooking?: boolean;
  /** Open the edit sheet on mount (from the list's `?edit=1` deep link). */
  initialEdit?: boolean;
  /** Open the template comparison on mount (from the list's `?compare=1`). */
  initialCompare?: boolean;
}

/**
 * The control center shell: identity and live counts up top, everything
 * operational behind tabs. Overview owns the signals; the tabs own the detail.
 */
const DepartureGroupDetailView = ({
  detail,
  role,
  moveTargets,
  branches,
  agentPanel,
  seatHoldSweep,
  financialSafety,
  visibleTabs,
  initialTab,
  initialAddBooking = false,
  initialEdit = false,
  initialCompare = false,
}: DepartureGroupDetailViewProps) => {
  const locale = useLocale();
  const td = useTranslations("detail");
  const say = useDataLabel();
  const can = useDepartureCapabilities(role);
  const canCreateBrochure = capabilitiesForVault(role).manageVault;
  const { group } = detail;
  const router = useRouter();
  const [isGeneratingBrochure, setIsGeneratingBrochure] = useState(false);

  const handleCreateBrochure = useCallback(async () => {
    setIsGeneratingBrochure(true);
    try {
      const result = await createDepartureGroupBrochureAction({
        departureGroupId: group.id,
      });
      if (result.ok) {
        toast.add({
          title: say("Brochure generated"),
          description:
            say("Saved to the Document Vault, under Brochure — ready to send."),
        });
      } else {
        toast.add({
          title: say("Could not generate the brochure"),
          description: result.error,
        });
      }
    } finally {
      setIsGeneratingBrochure(false);
    }
  }, [group.id]);

  const searchParams = useSearchParams();
  const requestedTab = searchParams.get("tab") as DepartureGroupTabId | null;
  const tab =
    requestedTab && visibleTabs.includes(requestedTab)
      ? requestedTab
      : initialTab;
  const blockerId = searchParams.get("blocker");
  const focusedBlocker = findDepartureBlocker(
    detail.overview.blockers,
    tab,
    blockerId,
  );
  const recordIds = focusedBlocker?.recordIds;
  // Followed from a queue, but someone has dealt with it since.
  const issueResolved =
    blockerId !== null &&
    !detail.overview.blockers.some((blocker) => blocker.id === blockerId);
  // Only this blocker names customisations. The others on the Pilgrims tab
  // (the minimum-size decision) are about every booking.
  const deviationIds =
    focusedBlocker?.id === "unarranged-deviations" ? recordIds : undefined;
  const affectedBookings = deviationIds
    ? new Set(
        detail.manifest
          .filter((pilgrim) =>
            pilgrim.deviations.some((d) => deviationIds.includes(d.id)),
          )
          .map((pilgrim) => pilgrim.bookingId),
      ).size
    : undefined;
  const [pending, setPending] = useState<PendingGroupAction | null>(null);
  const [addBookingOpen, setAddBookingOpen] = useState(
    initialAddBooking && can.addBookings,
  );
  const [editOpen, setEditOpen] = useState(initialEdit && can.editGroupDetails);
  const [compareOpen, setCompareOpen] = useState(initialCompare);

  const openAddBooking = () => setAddBookingOpen(true);

  // Left to the compiler to memoise.
  const goToTab = (next: DepartureGroupTabId) => {
    if (!visibleTabs.includes(next)) return;
    remember(`${group.id}:scroll:${tab}`, scrollPosition());
    window.history.pushState(null, "", "?tab=" + next);
    // Back to where they were on that tab, once its content has rendered.
    restoreScroll(recall<number>(`${group.id}:scroll:${next}`) ?? 0);
    };

  /**
   * Persists a group-level decision. Archive has its own action; the rest go
   * through the lifecycle action, which cascades into bookings when cancelling.
   */
  const runGroupAction = async (
    action: PendingGroupAction,
  ): Promise<GroupActionOutcome> => {
      if (action.type === "ARCHIVE") {
        const result = await archiveDepartureGroupAction(group.id);
        if (!result.ok) return { ok: false, error: result.error };
        toast.add({
          title: say("Group archived"),
          description: td("movedToArchive", { name: result.groupName }),
        });
        router.push("/departure-groups");
        return { ok: true };
      }

      const result = await setGroupLifecycleAction({
        groupId: group.id,
        action: action.type,
        ...(action.type === "CANCEL"
          ? { reason: action.reason?.trim() || "Departure group cancelled." }
          : action.reason
            ? { reason: action.reason }
            : {}),
      });

      if (!result.ok) return { ok: false, error: result.error };

      if (action.type === "CLOSE_SALES") {
        toastSalesClosed(group.id, result.groupName);
        return { ok: true };
      }

      toast.add({
        title:
          action.type === "CANCEL"
            ? say("Group cancelled")
            : action.type === "MARK_READY"
              ? say("Marked ready to depart")
              : action.type === "REOPEN_SALES"
                ? say("Sales reopened")
                : action.type === "MARK_DEPARTED"
                  ? say("Departure recorded")
                : say("Sales closed"),
        description:
          action.type === "CANCEL"
            ? td("cancelled", { name: result.groupName, count: result.cancelledBookings ?? 0 })
            : result.groupName,
      });
      return { ok: true };
  };

  const tabs = DEPARTURE_GROUP_TABS.filter((entry) =>
    visibleTabs.includes(entry.id),
  );

  const salesClosed = group.salesStatus === "SALES_CLOSED";
  const intake = bookingIntake(group);
  const isCancelled = group.groupStatus === "CANCELLED";
  const unrecorded = departureNotRecorded(group);
  const recordDeparture = () =>
    setPending({
      type: "MARK_DEPARTED",
      group,
      departureOverride: group.groupStatus !== "READY_TO_DEPART",
    });

  const renderTab = () => {
    switch (tab) {
      case "overview":
        return (
          <OverviewTab
            overview={detail.overview}
            queueProposals={proposalsByBlocker(
              detail,
              agentPanel.openProposals,
            )}
            hasAgentProposals={agentPanel.openProposals.length > 0}
            snapshot={detail.snapshot}
            pricing={detail.pricing}
            costing={detail.costing}
            bookingCount={detail.bookings.length}
            manifest={detail.manifest}
            role={role}
            onNavigate={goToTab}
            onEditDecision={
              can.editGroupDetails ? () => setEditOpen(true) : undefined
            }
            agentState={
              agentPanel.status?.lastReview
                ? {
                    lastRunAt: agentPanel.status.lastReview.at,
                    nextRunAt: agentPanel.status.nextEligibleAt,
                  }
                : null
            }
          />
        );
      case "pilgrims":
        return (
          <PilgrimsBookingsTab
            seatHoldSweep={seatHoldSweep}
            deviationIds={deviationIds}
            manifest={detail.manifest}
            bookings={detail.bookings}
            group={group}
            snapshot={detail.snapshot}
            pricing={detail.pricing}
            moveTargets={moveTargets}
            activity={detail.activity}
            role={role}
            flights={detail.flights}
            accommodations={detail.accommodations}
            transports={detail.transports}
            serviceAddons={detail.serviceAddons}
          />
        );
      case "flights":
        return (
          <FlightsTab
            recordIds={recordIds}
            ticketingPilgrimIds={focusedBlocker?.deadline?.travellerIds}
            groupId={group.id}
            groupDepartureDate={group.departureDate}
            groupReturnDate={group.returnDate}
            flights={detail.flights}
            manifest={detail.manifest}
            role={role}
          />
        );
      case "hotels":
        return (
          <HotelsRoomsTab
            accommodationIds={
              focusedBlocker?.id.startsWith("hotel-") ? recordIds : undefined
            }
            roomingPilgrimIds={
              focusedBlocker?.id === "rooming-incomplete"
                ? recordIds
                : undefined
            }
            groupId={group.id}
            groupCode={group.groupCode}
            accommodations={detail.accommodations}
            manifest={detail.manifest}
            role={role}
          />
        );
      case "transport":
        return (
          <TransportTab
            recordIds={recordIds}
            groupId={group.id}
            transports={detail.transports}
            manifest={detail.manifest}
            role={role}
          />
        );
      case "payments":
        return (
          <PaymentsTab
            financialSafety={financialSafety}
            recordIds={recordIds}
            payments={detail.payments}
            bookings={detail.bookings}
            manifest={detail.manifest}
            pricing={detail.pricing}
            group={group}
            activity={detail.activity}
            role={role}
          />
        );
      case "documents":
        return (
          <DocumentsVisaTab
            manifest={detail.manifest}
            bookings={detail.bookings}
            group={group}
            activity={detail.activity}
            snapshot={detail.snapshot}
            role={role}
            recordIds={recordIds}
          />
        );
      case "readiness":
        return (
          <ReadinessTab
            recordIds={recordIds}
            items={detail.readinessItems}
            summary={detail.overview.readiness}
            role={role}
          />
        );
      case "guide":
        return (
          <GuideOperationsTab
            onEditAssignment={
              can.editGroupDetails
                ? () => setEditOpen(true)
                : undefined
            }
            group={group}
            tasks={detail.tasks}
            flights={detail.flights}
            transports={detail.transports}
            readinessItems={detail.readinessItems}
            role={role}
          />
        );
      case "agent":
        return <AgentTab groupId={group.id} panel={agentPanel} role={role} />;
      case "activity":
        return (
          <ActivityTab
            departureGroupId={group.id}
            activity={detail.activity}
            currency={detail.pricing.currency || "LKR"}
          />
        );
      default:
        return null;
    }
  };

  return (
    <>
      <ConfirmActionDialog
        pending={pending}
        onClose={() => setPending(null)}
        onConfirmed={runGroupAction}
      />
      {can.addBookings && (
        <MountWhenOpened open={addBookingOpen}>
          <AddBookingSheet
            open={addBookingOpen}
            onOpenChange={setAddBookingOpen}
            group={group}
            pricing={detail.pricing}
            existingBookingCount={detail.bookings.length}
            role={role}
          />
        </MountWhenOpened>
      )}
      {can.editGroupDetails && (
        <MountWhenOpened open={editOpen}>
          <EditGroupDetailsSheet
            group={group}
            pricing={detail.pricing}
            costing={detail.costing}
            branches={branches}
            role={role}
            open={editOpen}
            onClose={() => setEditOpen(false)}
          />
        </MountWhenOpened>
      )}
      <MountWhenOpened open={compareOpen}>
        <TemplateComparisonDialog
          group={group}
          snapshot={detail.snapshot}
          pricing={detail.pricing}
          accommodations={detail.accommodations}
          transports={detail.transports}
          readinessItems={detail.readinessItems}
          role={role}
          open={compareOpen}
          onClose={() => setCompareOpen(false)}
        />
      </MountWhenOpened>

      <div className="mx-auto flex w-full flex-col gap-8 pb-10">
        <div>
          <PageHeader
            title={group.groupName}
            breadcrumb={[
              { title: say("Departure Groups"), link: "/departure-groups" },
              { title: group.groupName, link: `/departure-groups/${group.id}` },
            ]}
            subTitle={
              <>
                {group.groupCode}{" "}{say("· From:")}{" "}
                {/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
                  group.packageTemplateId,
                ) ? (
                  <a
                    href={`/packages/${group.packageTemplateId}?tab=groups`}
                    className="underline underline-offset-2 hover:text-foreground"
                  >
                    {group.packageTemplateName}
                  </a>
                ) : (
                  group.packageTemplateName
                )}
              </>
            }
            action={
              <div className="flex items-center gap-3">
                {unrecorded && can.editGroupDetails ? (
                  <Button variant="default" onClick={recordDeparture}>
                    <PlaneTakeoff />{" "}{say("Record departure")}
                  </Button>
                ) : (
                  can.addBookings &&
                  (intake.kind === "closed" ? (
                    <Button variant="outline" disabledReason={intake.reason}>
                      <Lock /> {say(intake.label)}
                      <span className="sr-only">. {intake.reason}</span>
                    </Button>
                  ) : (
                    <Button variant="default" onClick={openAddBooking}>
                      <Plus /> {say(intake.label)}
                    </Button>
                  ))
                )}
                <DropdownMenu>
                  <DropdownMenuTrigger
                    render={
                      <Button
                        variant="outline_without_border"
                        aria-label={say("More group actions")}
                      >
                        <MoreVertical />
                      </Button>
                    }
                  />
                  <DropdownMenuContent align="end">
                    {can.editGroupDetails && !isCancelled && (
                      <DropdownMenuItem onClick={() => setEditOpen(true)}>
                        <Pencil />{" "}{say("Edit Group Details")}
                      </DropdownMenuItem>
                    )}
                    <DropdownMenuItem onClick={() => setCompareOpen(true)}>
                      <GitCompare />{" "}{say("Compare with Package Template")}
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      render={<Link href={`/itinerary-services/${group.id}`} />}
                    >
                      <MapIcon />{" "}{say("Itinerary & Vouchers")}
                    </DropdownMenuItem>
                    {canCreateBrochure && (
                      <DropdownMenuItem
                        disabled={isGeneratingBrochure}
                        onClick={handleCreateBrochure}
                      >
                        <FileText />{" "}
                        {isGeneratingBrochure
                          ? say("Generating Brochure…")
                          : say("Create Brochure (PDF)")}
                      </DropdownMenuItem>
                    )}
                    {can.editGroupDetails && !isCancelled && (
                      <>
                        <DropdownMenuSeparator />
                        {salesClosed ? (
                          <DropdownMenuItem
                            onClick={() =>
                              setPending({ type: "REOPEN_SALES", group })
                            }
                          >
                            <LockOpen />{" "}{say("Reopen Sales")}
                          </DropdownMenuItem>
                        ) : (
                          <DropdownMenuItem
                            onClick={() =>
                              setPending({ type: "CLOSE_SALES", group })
                            }
                          >
                            <Lock />{" "}{say("Close Sales")}
                          </DropdownMenuItem>
                        )}
                        {/* The lifecycle runs PLANNING → PREPARING → READY →
                            DEPARTED → COMPLETED → CLOSED. Only the step the
                            group is actually at is offered, so the menu reads
                            as the next thing to do rather than a list of
                            states. */}
                        {!unrecorded &&
                          group.groupStatus !== "READY_TO_DEPART" &&
                          group.groupStatus !== "DEPARTED" &&
                          group.groupStatus !== "COMPLETED" &&
                          group.groupStatus !== "CLOSED" && (
                            <DropdownMenuItem
                                onClick={() =>
                                setPending({ type: "MARK_READY", group })
                              }
                            >
                              <ShieldCheck />{" "}{say("Mark Ready to Depart")}
                            </DropdownMenuItem>
                          )}
                        {(group.groupStatus === "READY_TO_DEPART" ||
                          unrecorded) && (
                          <DropdownMenuItem onClick={recordDeparture}>
                            <PlaneTakeoff />{" "}{say("Record Departure")}
                          </DropdownMenuItem>
                        )}
                        {group.groupStatus === "DEPARTED" && (
                          <DropdownMenuItem
                            onClick={() =>
                              setPending({ type: "MARK_COMPLETED", group })
                            }
                          >
                            <PlaneLanding />{" "}{say("Mark Completed")}
                          </DropdownMenuItem>
                        )}
                        {group.groupStatus === "COMPLETED" && (
                          <DropdownMenuItem
                            onClick={() =>
                              setPending({ type: "CLOSE_GROUP", group })
                            }
                          >
                            <CheckCheck />{" "}{say("Close Group")}
                          </DropdownMenuItem>
                        )}
                      </>
                    )}
                    {can.cancelOrArchiveGroup && (
                      <>
                        <DropdownMenuSeparator />
                        {!isCancelled && (
                          <DropdownMenuItem
                            variant="destructive"
                            onClick={() =>
                              setPending({
                                type: "CANCEL",
                                group,
                                affectedBookings: detail.bookings.filter(
                                  (b) => b.bookingStatus !== "CANCELLED",
                                ).length,
                              })
                            }
                          >
                            <Ban />{" "}{say("Cancel Group")}
                          </DropdownMenuItem>
                        )}
                        <DropdownMenuItem
                          onClick={() => setPending({ type: "ARCHIVE", group })}
                        >
                          <Archive />{" "}{say("Archive Group")}
                        </DropdownMenuItem>
                      </>
                    )}
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            }
          />

          {/* Identity strip: status language plus the three live counts. */}
          <div className="mt-5 flex flex-wrap items-center justify-between gap-4">
            <div className={UI_ROW.actions}>
              <JourneyTypeBadge value={group.journeyType} filled />
              {!hasDeparted(group) && (
                <SalesStatusBadge value={group.salesStatus} filled />
              )}
              {departureNotRecorded(group) ? (
                <DepartureNotRecordedBadge filled />
              ) : (
                <GroupStatusBadge value={group.groupStatus} filled />
              )}
              <ReadinessStatusBadge value={group.readinessStatus} filled />
            </div>

            <div className={`${UI_TEXT.bodyMuted} flex flex-wrap items-center gap-x-5 gap-y-1`}>
              <span className={UI_ROW.icon}>
                <CalendarDays className={UI_ICON.sm} />
                {formatDate(group.departureDate, locale)} –{" "}
                {formatDate(group.returnDate, locale)}
              </span>
              <span
                className={
                  group.daysUntilDeparture >= 0 &&
                  group.daysUntilDeparture <= 14
                    ? cn("font-medium", TONE_TEXT.warning)
                    : ""
                }
              >
                {departureCountdown(group.daysUntilDeparture)}
              </span>
              <span className={UI_ROW.icon}>
                <Users className={UI_ICON.sm} />
                <strong className="tabular-nums text-foreground">
                  {group.bookedSeats}
                </strong>{" "}
                {say("booked")}
                {group.heldSeats > 0 && (
                  <>
                    {" "}
                    · <span className="tabular-nums">{group.heldSeats}</span>{" "}{say("on hold")}
                  </>
                )}{" "}
                / <span className="tabular-nums">{group.capacity}</span>{" "}
                {say("capacity")}
              </span>
              {!hasDeparted(group) && (
                <span className="tabular-nums">
                  {group.availableSeats}{" "}
                  {group.availableSeats === 1 ? say("seat") : "seats"}{" "}{say("available")}
                </span>
              )}
            </div>
          </div>
        </div>

        <div>
          <Tabs
            value={tab}
            onValueChange={(next) => goToTab(next as DepartureGroupTabId)}
          >
            <TabsList
              mdShadow
              className="w-full"
            >
              {tabs.map((entry) => (
                <TabsTrigger
                  key={entry.id}
                  value={entry.id}
                  id={`group-tab-${entry.id}`}
                  // Only the selected tab has a panel to point at.
                  aria-controls={
                    entry.id === tab ? "group-tabpanel" : undefined
                  }
                >
                  {say(entry.label)}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>

          {/* Only the active tab is mounted — ten operational tabs is too much
            work to render eagerly. */}
          <div
            id="group-tabpanel"
            role="tabpanel"
            aria-labelledby={`group-tab-${tab}`}
            className="mt-6 min-h-100 space-y-4"
          >
            {issueResolved ? (
              <BookingIssueStrip
                issue={say("This issue was resolved")}
                showAllBookings={tab === "pilgrims"}
              />
            ) : (
              focusedBlocker &&
              tab === "pilgrims" && (
                <BookingIssueStrip
                  issue={focusedBlocker.title ?? focusedBlocker.message}
                  affected={
                    affectedBookings === undefined
                      ? focusedBlocker.deadline?.affectedLabel
                      : td("bookingsAffected", { count: affectedBookings })
                  }
                  showAllBookings
                />
              )
            )}
            {focusedBlocker && tab !== "pilgrims" && (
              <Card
                variant="md-shadow"
                aria-label={say("Action queue selection")}
                className={cn(
                  "flex lg:flex-row items-center justify-between gap-3 rounded-md border px-4 py-3",
                  TONE_STAT_CARD.info,
                )}
              >
                <div>
                  <p className={UI_TEXT.meta}>{say("Action queue")}</p>
                  <p className="text-sm font-medium">{focusedBlocker.message}</p>
                  {focusedBlocker?.deadline && focusedBlocker.dueAt && (
                    <p className={`${UI_TEXT.meta} mt-1`}>
                      {focusedBlocker.deadline.source} ·{" "}
                      <time dateTime={focusedBlocker.dueAt}>
                        {formatDateTime(focusedBlocker.dueAt, locale)}
                      </time>
                    </p>
                  )}
                  {focusedBlocker?.deadline && (
                    <p className={`${UI_TEXT.bodyMuted} mt-1`}>
                      {focusedBlocker.deadline.nextStep}
                    </p>
                  )}
                </div>
                <div className="flex flex-wrap justify-end gap-2">
                  <Button
                    variant="ghost"
                    size="sm"
                    render={<Link href="?tab=overview" />}
                  >
                    {say("Back to action queue")}
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    render={<Link href={"?tab=" + tab} />}
                  >
                    {say("Show all records")}
                  </Button>
                </div>
              </Card>
            )}
            <div key={tab + ":" + (focusedBlocker?.id ?? "")}>{renderTab()}</div>
          </div>
        </div>
      </div>
    </>
  );
};

export default DepartureGroupDetailView;
