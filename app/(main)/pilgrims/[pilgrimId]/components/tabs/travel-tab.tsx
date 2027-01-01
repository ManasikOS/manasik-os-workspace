"use client";

import { useDataLabel } from "@/lib/i18n/use-data-label";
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
  const say = useDataLabel();
  const journey = profile.activeJourneyRaw;
  if (!journey)
    return (
      <EmptyState
        title={say("No active journey")}
        description={say("Travel details apply once this pilgrim is enrolled on a group.")}
      />
    );

  return (
    <div className="flex flex-col gap-5">
      <DetailSection
        title={say("Flight")}
        act={
          <ToneBadge
            tone={journey.flight_status === "TICKETED" ? "success" : "warning"}
            label={
              say(FLIGHT_STATUS_LABELS[journey.flight_status] ??
              journey.flight_status)
            }
          />
        }
      >
        <p className={UI_TEXT.bodyMuted}>
          {say("Flight legs, PNR and seat allocation are managed on the departure group's Flights tab and reflected here.")}
        </p>
      </DetailSection>

      <DetailSection
        title={say("Rooming")}
        act={
          <ToneBadge
            tone={
              journey.room_assignment_status === "UNASSIGNED"
                ? "warning"
                : "success"
            }
            label={
              say(ROOM_STATUS_LABELS[journey.room_assignment_status] ??
              journey.room_assignment_status)
            }
          />
        }
      >
        <p className={UI_TEXT.bodyMuted}>
          {journey.room_assignment_status === "UNASSIGNED"
            ? say("No room assigned yet. Rooming is managed from the departure group's Hotels & Rooms tab.")
            : say("A room has been assigned for this journey. See the departure group's Hotels & Rooms tab for the hotel, room number and occupants.")}
        </p>
      </DetailSection>

      <DetailSection
        title={say("Group Logistics")}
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
            <ExternalLink />{" "}{say("Manage in")}{" "}{journey.group_name}
          </Button>
        }
      >
        <FieldGrid>
          <Field
            label={say("Guide")}
            value={journey.primary_guide_name ?? "Not yet assigned"}
          />
          <Field label={say("Departs")} value={journey.departure_date} />
        </FieldGrid>
      </DetailSection>
    </div>
  );
}
