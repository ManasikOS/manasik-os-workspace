"use client";

import React from "react";

import type { PackageRow } from "@/lib/types/database";
import { Badge } from "@/components/ui/badge";
import {
  DetailSection,
  Field,
  FieldGrid,
  Row,
  RowList,
  TabEmpty,
} from "@/components/shared/detail-field";
import { UI_STACK, UI_TEXT } from "@/design-tokens";

export default function JourneyTab({ pkg }: { pkg: PackageRow }) {
  return (
    <div className={UI_STACK.page}>
      <DetailSection title="Journey">
        <FieldGrid>
          <Field label="Duration" value={pkg.duration} />
          <Field
            label="Days / Nights"
            value={`${pkg.days}D / ${pkg.nights}N`}
          />
        </FieldGrid>
        <p className={UI_TEXT.meta}>
          Flight routing (origin, gateway, airline, cabin class) is set per
          Departure Group, not on the template — see the group&apos;s own
          Flights tab.
        </p>
      </DetailSection>

      <DetailSection title="Itinerary">
        {pkg.itinerary.length === 0 ? (
          <TabEmpty title="No itinerary days added yet" />
        ) : (
          <RowList>
            {pkg.itinerary
              .slice()
              .sort((a, b) => a.dayNumber - b.dayNumber)
              .map((day) => (
                <Row
                  key={day.id}
                  title={`Day ${day.dayNumber} · ${day.title}`}
                  meta={day.location}
                  aside={
                    day.category && (
                      <Badge variant="outline" className={UI_TEXT.micro}>
                        {day.category}
                      </Badge>
                    )
                  }
                >
                  <p className={UI_TEXT.bodyMuted}>{day.description}</p>
                </Row>
              ))}
          </RowList>
        )}
      </DetailSection>
    </div>
  );
}
