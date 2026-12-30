"use client";

import { Button } from "@/components/ui/button";
import { EmptyState, ToneBadge } from "@/components/ui/tone-badge";
import {
  DetailSection,
  Field,
  FieldGrid,
} from "@/components/shared/detail-field";
import { ExternalLink } from "lucide-react";
import Link from "next/link";
import React from "react";

import { UI_TEXT } from "@/design-tokens";
import type { PilgrimProfile } from "../../../types";
import { FLIGHT_STATUS_LABELS, ROOM_STATUS_LABELS } from "../../../utils";

export default function TravelTab({ profile }: { profile: PilgrimProfile }) {
  const journey = profile.activeJourneyRaw;
  if (!journey)
    return (
      <EmptyState
        title="No active journey"
        description="Travel details apply once this pilgrim is enrolled on a group."
      />
    );

  return (
    <div className="flex flex-col gap-5">
      <DetailSection
        title="Flight"
        act={
          <ToneBadge
            tone={journey.flight_status === "TICKETED" ? "success" : "warning"}
            label={
              FLIGHT_STATUS_LABELS[journey.flight_status] ??
              journey.flight_status
            }
          />
        }
      >
        <p className={UI_TEXT.bodyMuted}>
          Flight legs, PNR and seat allocation are managed on the departure
          group&apos;s Flights tab and reflected here.
        </p>
      </DetailSection>

      <DetailSection
        title="Rooming"
        act={
          <ToneBadge
            tone={
              journey.room_assignment_status === "UNASSIGNED"
                ? "warning"
                : "success"
            }
            label={
              ROOM_STATUS_LABELS[journey.room_assignment_status] ??
              journey.room_assignment_status
            }
          />
        }
      >
        <p className={UI_TEXT.bodyMuted}>
          {journey.room_assignment_status === "UNASSIGNED"
            ? "No room assigned yet. Rooming is managed from the departure group's Hotels & Rooms tab."
            : "A room has been assigned for this journey. See the departure group's Hotels & Rooms tab for the hotel, room number and occupants."}
        </p>
      </DetailSection>

      <DetailSection
        title="Group Logistics"
        act={
          <Button
            variant="ghost"
            size="sm"
            render={
              <Link
                href={`/departure-groups/${journey.departure_group_id}?tab=flights`}
              />
            }
          >
            <ExternalLink /> Manage in {journey.group_name}
          </Button>
        }
      >
        <FieldGrid>
          <Field
            label="Guide"
            value={journey.primary_guide_name ?? "Not yet assigned"}
          />
          <Field label="Departs" value={journey.departure_date} />
        </FieldGrid>
      </DetailSection>
    </div>
  );
}
