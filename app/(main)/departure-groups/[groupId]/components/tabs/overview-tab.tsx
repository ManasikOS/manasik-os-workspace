"use client";

import { plural } from "@/lib/copilot/sales/format";
import SectionHeading from "@/components/shared/section-heading";
import { useDepartureCapabilities } from "@/app/(main)/departure-groups/capabilities-context";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

import { type StaffRole } from "@/lib/access/departure-groups-access";
import { cn } from "@/lib/utils";
import { ArrowRight, CalendarClock, ChevronDown, CircleCheck, UserRound, ClipboardCheck, Users, DollarSign, Scale, TrendingUp, Wallet } from "lucide-react";
import React, { useState } from "react";
import Link from "next/link";
import type { QueueProposal } from "../../../queue-proposals";
import QueueProposalCard, {
  type QueueProposalDecision,
} from "../queue-proposal-card";
import DepartureForecastCards from "../departure-forecast-cards";
import { blockerUrgencyLabel, departureBlockerHref } from "../../../attention";

import {
  ProgressBar,
  SupplierStatusBadge,
} from "../../../components/status-badges";
import { hasDeparted } from "../../../booking-intake";
import type {
  DepartureGroupBlocker,
  DepartureGroupOverview,
  DepartureGroupManifestRow,
  DepartureGroupPackageSnapshot,
  DepartureGroupPricing,
  DepartureGroupCosting,
  DepartureGroupTabId,
  SupplierStatus,
} from "../../../types";
import {
  FLIGHT_STATUS_LABELS,
  SUPPLIER_STATUS_LABELS,
  departureCountdown,
  formatCurrency,
  formatDate,
  formatDateTime,
  formatShortDate,
  percentTone,
  readinessTone,
  relativeTimestamp,
  nextCheckLabel,
} from "../../../utils";
import { TONE_BAR, TONE_CLASS, TONE_TEXT, type Tone } from "@/lib/ui/tone";

import { ActorChip } from "@/components/ui/copilot-mark";
import { lazyDialog } from "@/lib/lazy-dialog";
import { UI_GRID, UI_ICON, UI_ROW, UI_STACK, UI_TEXT } from "@/design-tokens";
import { KpiCard } from "@/components/data-table/kpi-card";
const loadProposalDecisionDialog = () =>
  import("../proposal-decision-dialog");
const ProposalDecisionDialog = lazyDialog(loadProposalDecisionDialog);

interface OverviewTabProps {
  queueProposals: Map<string, QueueProposal[]>;
  hasAgentProposals: boolean;
  overview: DepartureGroupOverview;
  snapshot: DepartureGroupPackageSnapshot;
  pricing: DepartureGroupPricing;
  costing: DepartureGroupCosting | null;
  /** Number of bookings (contracts), distinct from seats — see `group.bookedSeats`. */
  bookingCount: number;
  manifest: DepartureGroupManifestRow[];
  role: StaffRole;
  onNavigate: (tab: DepartureGroupTabId) => void;
  onEditDecision?: () => void;
  /** Cadence only — `state.lastRunAt`/`nextRunAt`. Deliberately not the full Agent tab payload; see the Blockers card below. */
  agentState: { lastRunAt: string | null; nextRunAt: string | null } | null;
}

function CategoryCircleProgress({
  label,
  percent,
  complete,
  total,
  tone,
  onClick,
}: {
  label: string;
  percent: number;
  complete: number;
  total: number;
  tone: Tone;
  onClick: () => void;
}) {
  const r = 14;
  const circumference = 2 * Math.PI * r;
  const dash = (percent / 100) * circumference;

  return (
    <button
      type="button"
      onClick={onClick}
      className="group/circ flex items-center gap-2.5 text-left transition-opacity hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
    >
      <svg
        width="36"
        height="36"
        viewBox="0 0 36 36"
        className={cn("shrink-0 -rotate-90", TONE_TEXT[tone])}
      >
        <circle
          cx="18"
          cy="18"
          r={r}
          fill="none"
          stroke="currentColor"
          strokeWidth="3"
          className="text-muted/60"
        />
        <circle
          cx="18"
          cy="18"
          r={r}
          fill="none"
          stroke="currentColor"
          strokeWidth="3"
          strokeLinecap="round"
          strokeDasharray={`${dash} ${circumference}`}
        />
      </svg>
      <div className="min-w-0">
        <p className={`${UI_TEXT.label} group-hover/circ:text-primary transition-colors truncate`}>
          {label}
        </p>
        <p
          className={cn("text-xs font-semibold tabular-nums", TONE_TEXT[tone])}
        >
          {percent}%
          <span className="ml-1 font-normal text-muted-foreground">
            {complete}/{total}
          </span>
        </p>
      </div>
    </button>
  );
}

/** Short team tag for an issue that doesn't name its own. */
const TAB_DOMAIN: Partial<Record<DepartureGroupTabId, string>> = {
  documents: "VISA",
  payments: "FINANCE",
};

/** One queue issue: two lines, with the detail behind a disclosure. */
function ActionQueueRow({
  blocker,
  href,
  travellerNames,
}: {
  blocker: DepartureGroupBlocker;
  href: string;
  travellerNames: Map<string, string>;
}) {
  const danger =
    blocker.urgency === "OVERDUE" ||
    (blocker.severity === "CRITICAL" && blocker.urgency !== "EARLY_WARNING");
  const { deadline } = blocker;
  const domain = blocker.domain ?? TAB_DOMAIN[blocker.tab] ?? "OPERATIONS";
  const travellers = deadline?.travellerIds?.length ?? 0;
  const names =
    deadline?.travellerIds?.flatMap((id) => {
      const name = travellerNames.get(id);
      return name ? [{ id, name }] : [];
    }) ?? [];
  // With nobody assigned, `owner` falls back to the responsible role.
  const owner =
    blocker.owner && blocker.owner !== blocker.domain
      ? blocker.owner
      : "Unassigned";
  const meta = [
    blockerUrgencyLabel(blocker),
    blocker.dueAt && formatShortDate(blocker.dueAt),
    travellers > 0 &&
      travellers + (travellers === 1 ? " traveller" : " travellers"),
    owner,
  ]
    .filter(Boolean)
    .join(" · ");

  const summary = (
    <>
      <span className={UI_ROW.default}>
        <span
          aria-hidden="true"
          className={cn(
            "size-1.5 shrink-0 rounded-full",
            TONE_BAR[danger ? "danger" : "warning"],
          )}
        />
        <span className={`${UI_TEXT.bodyStrong} min-w-0 sm:truncate`}>
          {blocker.title ?? blocker.message}
        </span>
        <span className="shrink-0 rounded-sm bg-muted px-1.5 py-0.5 text-xs font-medium text-muted-foreground">
          {domain === "OPERATIONS" ? "OPS" : domain}
        </span>
        {deadline && (
          <ChevronDown
            aria-hidden="true"
            className="size-3.5 shrink-0 text-muted-foreground transition-transform group-open/detail:rotate-180"
          />
        )}
      </span>
      <span className={`${UI_TEXT.meta} mt-0.5 block pl-3.5`}>
        {meta}
      </span>
    </>
  );

  return (
    <div className="group/row -mx-2 flex items-start justify-between gap-3 rounded-sm px-2 py-2 hover:bg-muted/50">
      {deadline ? (
        <details className="group/detail min-w-0 flex-1">
          <summary className="cursor-pointer list-none rounded-sm focus-visible:outline-2 focus-visible:outline-primary [&::-webkit-details-marker]:hidden">
            {summary}
          </summary>
          <div className={`${UI_TEXT.meta} mt-2 space-y-1 pl-3.5`}>
            <p className={UI_TEXT.body}>{deadline.nextStep}</p>
            {blocker.dueAt && (
              <p>
                {deadline.source} ·{" "}
                <time dateTime={blocker.dueAt}>
                  {formatDateTime(blocker.dueAt)}
                </time>
              </p>
            )}
            <p>{deadline.affectedLabel}</p>
            {names.length > 0 && (
              <ul className="no-scrollbar max-h-36 space-y-1 overflow-y-auto">
                {names.map(({ id, name }) => (
                  <li key={id}>{name}</li>
                ))}
              </ul>
            )}
          </div>
        </details>
      ) : (
        <div className="min-w-0 flex-1">{summary}</div>
      )}
      <Button
        variant="ghost"
        size="sm"
        className="shrink-0  -transparent text-muted-foreground group-hover/row:shadow-xs group-hover/row:bg-card group-hover/row:text-foreground"
        aria-label={blocker.actionLabel}
        render={<Link href={href} />}
      >
        <span className="hidden sm:inline">{blocker.actionLabel}</span>
        <ArrowRight className={UI_ICON.sm} />
      </Button>
    </div>
  );
}

/**
 * Answers four questions before anything else: is this group safe to depart,
 * what is blocked, what needs action today, and who owns it. Every red or amber
 * item on this tab links to the exact place that resolves it.
 */
const OverviewTab = ({
  queueProposals,
  hasAgentProposals,
  overview,
  snapshot,
  pricing,
  costing,
  bookingCount,
  manifest,
  role,
  onNavigate,
  onEditDecision,
  agentState,
}: OverviewTabProps) => {
  const can = useDepartureCapabilities(role);
  const { group, readiness, payments, blockers, suppliers, recentActivity } =
    overview;
  const [showAllActions, setShowAllActions] = useState(false);
  const [review, setReview] = useState<{
    entry: QueueProposal;
    intent?: QueueProposalDecision;
  } | null>(null);
  const visibleActions = showAllActions ? blockers : blockers.slice(0, 5);
  const travellerNames = new Map(manifest.map((row) => [row.id, row.fullName]));
  // The same issues the queue marks critical, so the two never disagree.
  // `readiness.blockerCount` only covers stuck checklist items, so the
  // Readiness tab names it "Blocked or at risk" rather than "blockers".
  const criticalCount = blockers.filter(
    (blocker) => blocker.severity === "CRITICAL",
  ).length;

  // What's actually on track, named specifically — not a generic "all
  // clear." Falls back to the generic line only when there's nothing to
  // name yet (a brand-new group with no categories scored).
  const onTrackCategories = readiness.categories.filter(
    (c) => c.status === "READY",
  );
  const watchedLine =
    blockers.length === 0
      ? onTrackCategories.length > 0
        ? `${onTrackCategories.map((c) => c.label).join(", ")} ${onTrackCategories.length === 1 ? "is" : "are"} all tracking on schedule.`
        : "No outstanding blockers for this group."
      : null;

  return (
    <div className="flex flex-col gap-6">
      <Card className="gap-4" id="action-queue">
        <SectionHeading
          title="Action queue"
          act={
            <span className={UI_TEXT.meta}>
              {blockers.length > 0
                ? blockers.length +
                  (blockers.length === 1 ? " open issue" : " open issues") +
                  " · Most urgent first"
                : "No open issues"}
            </span>
          }
        />

        {review && (
          <ProposalDecisionDialog
            proposal={review.entry.proposal}
            affectedRecords={review.entry.affectedRecords}
            intent={review.intent}
            role={role}
            open
            onClose={() => setReview(null)}
          />
        )}

        {blockers.length === 0 ? (
          <div
            className={cn(
              "flex items-center gap-2 rounded-sm px-3 py-2.5 text-sm",
              TONE_CLASS.success,
            )}
          >
            <CircleCheck className="size-4 shrink-0" />
            {watchedLine}
          </div>
        ) : (
          <ol className="divide-y divide-border/40">
            {visibleActions.map((blocker) => (
              <li key={blocker.id} className="space-y-2 py-1 first:pt-0">
                <ActionQueueRow
                  blocker={blocker}
                  href={departureBlockerHref(group.id, blocker)}
                  travellerNames={travellerNames}
                />
                {queueProposals.get(blocker.id)?.map((entry) => (
                  <QueueProposalCard
                    key={entry.proposal.id}
                    groupId={group.id}
                    entry={entry}
                    onReview={(intent) => setReview({ entry, intent })}
                  />
                ))}
              </li>
            ))}
          </ol>
        )}

        <div className={`${UI_TEXT.meta} -mt-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-1`}>
          <div className="flex flex-wrap items-center gap-x-4">
            {blockers.length > 5 && (
              <Button
                variant="ghost"
                size="xs"
                className="-ml-2 text-muted-foreground"
                aria-expanded={showAllActions}
                onClick={() => setShowAllActions((open) => !open)}
              >
                {showAllActions
                  ? "Show top 5"
                  : "Show all " + blockers.length + " issues"}
                <ChevronDown
                  className={cn("size-3.5", showAllActions && "rotate-180")}
                />
              </Button>
            )}
            {hasAgentProposals && (
              <Link href="?tab=agent" className="hover:underline">
                All Copilot proposals
              </Link>
            )}
          </div>
          {agentState && (
            <p>
              {agentState.lastRunAt
                ? "Copilot reviewed " + relativeTimestamp(agentState.lastRunAt)
                : "Copilot review pending"}
              {agentState.nextRunAt &&
                " · " + nextCheckLabel(agentState.nextRunAt)}
            </p>
          )}
        </div>
      </Card>

      {/* KPI row */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <KpiCard
          icon={<ClipboardCheck className={UI_ICON.mdMuted} />}
          title="Departure readiness"
          value={`${readiness.score}%`}
          desc={
            <div className={UI_STACK.sm}>
              <ProgressBar
                percent={readiness.score}
                tone={
                  readiness.status === "NOT_STARTED"
                    ? "neutral"
                    : readinessTone(readiness.status)
                }
              />
              <button
                type="button"
                className="text-left transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                onClick={() =>
                  document
                    .getElementById("action-queue")
                    ?.scrollIntoView({ block: "start" })
                }
              >
                {criticalCount} critical{" "}
                {criticalCount === 1 ? "issue" : "issues"} ·{" "}
                {readiness.dueTodayCount} due today
              </button>
            </div>
          }
        />
        <KpiCard
          icon={<CalendarClock className={UI_ICON.mdMuted} />}
          title="Departure countdown"
          value={
            group.daysUntilDeparture >= 0
              ? plural(group.daysUntilDeparture, "day")
              : `${plural(-group.daysUntilDeparture, "day")} ago`
          }
          desc={formatDate(group.departureDate)}
          valueClassName={
            group.daysUntilDeparture >= 0 && group.daysUntilDeparture <= 14
              ? TONE_TEXT.warning
              : undefined
          }
        />
        <KpiCard
          icon={<Users className={UI_ICON.mdMuted} />}
          title="Seats booked"
          value={`${group.bookedSeats} / ${group.capacity}`}
          desc={
            <button
              type="button"
              className="text-left transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
              onClick={() => onNavigate("pilgrims")}
            >
              {bookingCount} booking{bookingCount === 1 ? "" : "s"}
              {group.heldSeats > 0
                ? ` · ${group.heldSeats} seat${group.heldSeats === 1 ? "" : "s"} on hold`
                : ""}{" "}
              {hasDeparted(group) ? "" : ` · ${group.availableSeats} available`}
            </button>
          }
        />
      </div>

      {can.viewFinance && costing && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <KpiCard
            icon={<DollarSign className={UI_ICON.mdMuted} />}
            title="Est. cost / pilgrim"
            value={formatCurrency(
              costing.estimatedVariableCostPerPax,
              pricing.currency,
            )}
            desc={
              costing.fixedCostPerDeparture > 0
                ? `+ ${formatCurrency(costing.fixedCostPerDeparture, pricing.currency)} fixed per departure`
                : "No fixed cost recorded for this departure"
            }
          />
          <KpiCard
            icon={<Scale className={UI_ICON.mdMuted} />}
            title="Break-even headcount"
            value={
              costing.breakEvenHeadcount === null
                ? "—"
                : plural(costing.breakEvenHeadcount, "seat")
            }
            desc={
              costing.breakEvenHeadcount === null
                ? "Margin per seat is not positive at the current price"
                : `${costing.confirmedPax} confirmed so far`
            }
          />
          <KpiCard
            icon={<TrendingUp className={UI_ICON.mdMuted} />}
            title="Estimated margin"
            value={formatCurrency(
              costing.estimatedGrossMargin,
              pricing.currency,
            )}
            valueClassName={
              costing.estimatedGrossMargin < 0
                ? TONE_TEXT.danger
                : TONE_TEXT.success
            }
            desc={`At ${costing.confirmedPax} confirmed seat${costing.confirmedPax === 1 ? "" : "s"}, before actual supplier reconciliation`}
          />
          {payments ? (
            <KpiCard
              icon={<Wallet className={UI_ICON.mdMuted} />}
              title="Collection status"
              valueClassName={TONE_TEXT.success}
              value={formatCurrency(
                payments.collectedAmount,
                payments.currency,
              )}
              desc={
                <button
                  type="button"
                  className="text-left transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                  onClick={() => onNavigate("payments")}
                >
                  {formatCurrency(
                    payments.outstandingAmount,
                    payments.currency,
                  )}{" "}
                  outstanding
                </button>
              }
            />
          ) : (
            <KpiCard
              icon={<Wallet className={UI_ICON.mdMuted} />}
              title="Collection status"
              value="—"
              desc="Restricted to finance roles"
            />
          )}
        </div>
      )}

      {/* A forecast of a departure that has already happened has nothing to say. */}
      {overview.forecasts && group.daysUntilDeparture >= 0 && (
        <DepartureForecastCards
          forecasts={overview.forecasts}
          onEditDecision={onEditDecision}
          onOpenReadiness={() => onNavigate("readiness")}
        />
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        {/* Readiness by category */}
        <Card className="gap-4">
          <SectionHeading
            title="Readiness by category"
            act={
              <Button
                variant="link"
                size="sm"
                onClick={() => onNavigate("readiness")}
              >
                Open checklist <ArrowRight className={UI_ICON.sm} />
              </Button>
            }
          />
          {readiness.categories.length === 0 ? (
            <p className={UI_TEXT.bodyMuted}>
              No readiness checklist has been copied to this group yet.
            </p>
          ) : (
            <div className={UI_GRID.form}>
              {readiness.categories.map((category) => (
                <CategoryCircleProgress
                  key={category.category}
                  label={category.label}
                  percent={category.percent}
                  complete={category.complete}
                  total={category.total}
                  tone={percentTone(category.percent)}
                  onClick={() => onNavigate(category.tab)}
                />
              ))}
            </div>
          )}
        </Card>

        {/* Supplier summary */}
        <Card className="gap-4">
          <SectionHeading
            title="Supplier summary"
            act={
              <span className={UI_TEXT.meta}>
                Flights, hotels and transport
              </span>
            }
          />
          <div className="flex flex-col divide-y divide-border/30">
            {suppliers.map((supplier, index) => (
              <button
                key={`${supplier.label}-${index}`}
                type="button"
                onClick={() => onNavigate(supplier.tab)}
                className="flex items-center justify-between gap-3 py-2.5 text-left group/row"
              >
                <span className={`${UI_TEXT.body} group-hover/row:text-primary transition-colors truncate`}>
                  {supplier.label}
                </span>
                {isSupplierStatus(supplier.status) ? (
                  <SupplierStatusBadge value={supplier.status} />
                ) : (
                  <span className={UI_TEXT.meta}>
                    {FLIGHT_STATUS_LABELS[supplier.status]}
                  </span>
                )}
              </button>
            ))}
          </div>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        {/* Recent high-impact activity */}
        <Card className="gap-4 lg:col-span-2">
          <SectionHeading
            title="Recent high-impact activity"
            act={
              <Button
                variant="link"
                size="sm"
                onClick={() => onNavigate("activity")}
              >
                View all <ArrowRight className={UI_ICON.sm} />
              </Button>
            }
          />
          {recentActivity.length === 0 ? (
            <p className={UI_TEXT.bodyMuted}>
              No significant activity recorded yet.
            </p>
          ) : (
            <div className="flex flex-col gap-7">
              {recentActivity.map((entry) => (
                <div key={entry.id} className="flex items-start gap-3">
                  <div className="size-7 rounded-full bg-muted flex items-center justify-center shrink-0">
                    <UserRound className={UI_ICON.smMuted} />
                  </div>
                  <div className="min-w-0">
                    <p className={UI_TEXT.body}>{entry.message}</p>
                    <p className={`${UI_TEXT.caption} mt-0.5`}>
                      {relativeTimestamp(entry.createdAt)} ·{" "}
                      <ActorChip name={entry.actorName} inline />
                      {entry.isSystem && " · System"}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        {/* Snapshot provenance */}
        <Card className="gap-3">
          <SectionHeading
            title="Package as booked"
            act={<CalendarClock className={UI_ICON.mdMuted} />}
          />
          <p className={UI_TEXT.bodyStrong}>
            {snapshot.packageName}
          </p>
          <p className={UI_TEXT.numberMuted}>
            {snapshot.packageCode}
          </p>
          <p className={UI_TEXT.meta}>
            Copied {formatDate(snapshot.copiedAt)}. Later edits to the Package
            Template do not change this group.
          </p>
          {can.viewFinance && pricing.quadPrice !== null && (
            <p className={UI_TEXT.meta}>
              Quad from{" "}
              <span className="tabular-nums text-foreground">
                {formatCurrency(pricing.quadPrice, pricing.currency)}
              </span>
              {pricing.priceSource === "OVERRIDDEN" && (
                <span className={cn("ml-1", TONE_TEXT.warning)}>
                  (repriced)
                </span>
              )}
            </p>
          )}
          <p className={UI_TEXT.meta}>
            {snapshot.inclusions.length} inclusions ·{" "}
            {snapshot.itinerary.length} itinerary days
          </p>
          <p className={UI_TEXT.meta}>
            {departureCountdown(group.daysUntilDeparture)}
          </p>
        </Card>
      </div>
    </div>
  );
};

function isSupplierStatus(value: string): value is SupplierStatus {
  return value in SUPPLIER_STATUS_LABELS;
}

export default OverviewTab;
