"use client";

import { useDataLabel } from "@/lib/i18n/use-data-label";
import { Button } from "@/components/ui/button";
import { EmptyState, ProgressBar } from "@/components/ui/tone-badge";
import { KpiRow, KpiCard } from "@/components/data-table/kpi-card";
import {
  DetailSection,
  Field,
  FieldGrid,
  Row,
  RowList,
} from "@/components/shared/detail-field";
import { CheckCircle2, FileText, Luggage, Stamp, Wallet } from "lucide-react";
import React from "react";

import { UI_ICON, UI_ROW, UI_TEXT } from "@/design-tokens";
import type { PilgrimTabId } from "@/lib/access/pilgrims-access";
import { TONE_BAR, TONE_TEXT, percentTone } from "@/lib/ui/tone";
import { cn } from "@/lib/utils";
import type { PilgrimProfile } from "../../../types";
import {
  JOURNEY_TYPE_LABELS,
  VISA_STATUS_LABELS,
  formatExactLKR,
} from "../../../utils";

export default function OverviewTab({
  profile,
  visibleTabs,
  onNavigate,
}: {
  profile: PilgrimProfile;
  visibleTabs: PilgrimTabId[];
  onNavigate: (tab: PilgrimTabId) => void;
}) {
  const say = useDataLabel();
  const { activeJourney, nextActions } = profile;

  if (!activeJourney) {
    return (
      <EmptyState
        title={say("No active journey")}
        description={say("This person is not currently enrolled on a departure group.")}
      />
    );
  }

  /** A tile only links to a tab this role can open. */
  const open = (tab: PilgrimTabId) =>
    visibleTabs.includes(tab) ? () => onNavigate(tab) : undefined;

  const otherJourneys = profile.journeys.filter(
    (j) => j.journeyId !== activeJourney.journeyId,
  );

  return (
    <div className="flex flex-col gap-5">
      <KpiRow>
        <KpiCard
          icon={<FileText className={UI_ICON.mdMuted} />}
          title={say("Documents")}
          value={`${activeJourney.documentsCompleted} / ${activeJourney.documentsRequired}`}
          desc={
            <ProgressBar
              percent={activeJourney.documentPercent}
              tone={percentTone(activeJourney.documentPercent)}
              className="h-1"
            />
          }
          onSelect={open("documents")}
        />
        <KpiCard
          icon={<Stamp className={UI_ICON.mdMuted} />}
          title={say("Visa")}
          value={
            say(VISA_STATUS_LABELS[activeJourney.visaStatus] ??
            activeJourney.visaStatus)
          }
          desc={say(JOURNEY_TYPE_LABELS[activeJourney.journeyType])}
          onSelect={open("visa")}
        />
        <KpiCard
          icon={<Wallet className={UI_ICON.mdMuted} />}
          title={say("Balance Due")}
          value={
            activeJourney.outstandingBalance > 0
              ? formatExactLKR(activeJourney.outstandingBalance)
              : say("Paid")
          }
          desc={
            activeJourney.outstandingBalance > 0
              ? say("Outstanding on this booking")
              : say("Paid in full")
          }
          onSelect={open("payments")}
        />
        <KpiCard
          icon={<Luggage className={UI_ICON.mdMuted} />}
          title={say("Travel Setup")}
          value={
            activeJourney.flightStatus === "TICKETED"
              ? say("Ticketed")
              : "Flight pending"
          }
          desc={
            activeJourney.roomAssignmentStatus === "UNASSIGNED"
              ? say("Room pending")
              : say("Room assigned")
          }
          onSelect={open("travel")}
        />
      </KpiRow>

      <DetailSection title={say("Required Next Actions")}>
        {nextActions.length === 0 ? (
          <p className={`${UI_TEXT.bodyMuted} ${UI_ROW.default}`}>
            <CheckCircle2 className={cn(UI_ICON.md, TONE_TEXT.success)} />
            {say("Nothing is blocking this pilgrim right now.")}
          </p>
        ) : (
          <RowList>
            {nextActions.map((action) => (
              <Row
                key={action.id}
                title={
                  <span className={UI_ROW.default}>
                    <span
                      className={cn(
                        "size-2 shrink-0 rounded-full",
                        TONE_BAR[action.tone],
                      )}
                    />
                    {say(action.label)}
                  </span>
                }
                meta={action.dueLabel}
                aside={
                  <Button
                    variant="outline_without_border"
                    size="sm"
                    onClick={() => onNavigate(action.targetTab)}
                  >
                    {action.actionLabel}
                  </Button>
                }
              />
            ))}
          </RowList>
        )}
      </DetailSection>

      <DetailSection title={say("Journey Information")}>
        <FieldGrid>
          <Field
            label={say("Journey Type")}
            value={
              say(JOURNEY_TYPE_LABELS[activeJourney.journeyType] ??
              activeJourney.journeyType)
            }
          />
          <Field label={say("Departure Group")} value={activeJourney.groupName} />
          <Field label={say("Travel")} value={activeJourney.departureDate} />
          <Field
            label={say("Assigned Guide")}
            value={activeJourney.guideName ?? "Not yet assigned"}
          />
          <Field label={say("Branch")} value={activeJourney.branch} />
          <Field
            label={say("Booking Reference")}
            value={activeJourney.bookingReference}
          />
        </FieldGrid>
      </DetailSection>

      {otherJourneys.length > 0 && (
        <DetailSection title={say("Other Journeys")}>
          <RowList>
            {otherJourneys.map((j) => (
              <Row
                key={j.journeyId}
                title={j.groupName}
                aside={<span className={UI_TEXT.meta}>{j.departureDate}</span>}
              />
            ))}
          </RowList>
        </DetailSection>
      )}
    </div>
  );
}
