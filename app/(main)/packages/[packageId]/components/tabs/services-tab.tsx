"use client";

import React from "react";
import { CheckCircle2, XCircle } from "lucide-react";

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
import { UI_ICON, UI_ROW, UI_STACK, UI_TEXT } from "@/design-tokens";
import { cn } from "@/lib/utils";
import { TONE_TEXT } from "@/lib/ui/tone";

export default function ServicesTab({ pkg }: { pkg: PackageRow }) {
  return (
    <div className={UI_STACK.page}>
      <DetailSection
        title="Makkah Accommodation"
      >
        <FieldGrid>
          <Field label="Standard" value={pkg.makkah_accommodation_standard} />
          <Field label="Nights" value={pkg.makkah_nights} />
          <Field label="Meal Plan" value={pkg.makkah_meal_plan} />
          <Field label="Target Distance" value={pkg.makkah_target_distance} />
          <Field
            label="Occupancies"
            value={pkg.makkah_occupancies.join(", ")}
          />
          <Field
            label="Exact Hotel Guaranteed"
            value={
              pkg.makkah_exact_hotel_guarantee
                ? pkg.makkah_hotel || "Yes"
                : "No"
            }
          />
        </FieldGrid>
      </DetailSection>

      <DetailSection
        title="Madinah Accommodation"
      >
        <FieldGrid>
          <Field label="Standard" value={pkg.madinah_accommodation_standard} />
          <Field label="Nights" value={pkg.madinah_nights} />
          <Field label="Meal Plan" value={pkg.madinah_meal_plan} />
          <Field label="Target Distance" value={pkg.madinah_target_distance} />
          <Field
            label="Occupancies"
            value={pkg.madinah_occupancies.join(", ")}
          />
          <Field
            label="Exact Hotel Guaranteed"
            value={
              pkg.madinah_exact_hotel_guarantee
                ? pkg.madinah_hotel || "Yes"
                : "No"
            }
          />
        </FieldGrid>
      </DetailSection>

      <DetailSection
        title="Transport"
      >
        <FieldGrid>
          <Field label="Transport Type" value={pkg.transport_type} />
        </FieldGrid>
        {pkg.transport_requirements.length === 0 ? (
          <TabEmpty title="No transport requirements defined" />
        ) : (
          <RowList>
            {pkg.transport_requirements.map((t) => (
              <Row
                key={t.id}
                title={t.routeLabel}
                meta={`${t.startLocation} → ${t.destination} · ${t.vehicleStandard}`}
              />
            ))}
          </RowList>
        )}
      </DetailSection>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <DetailSection
          title="Inclusions"
        >
          {pkg.inclusions.length === 0 ? (
            <TabEmpty title="No inclusions listed" />
          ) : (
            <ul className={UI_STACK.sm}>
              {pkg.inclusions.map((i) => (
                <li
                  key={i}
                  className={`${UI_TEXT.body} flex items-start gap-2`}
                >
                  <CheckCircle2
                    className={cn(
                      UI_ICON.lead,
                      TONE_TEXT.success,
                    )}
                  />{" "}
                  {i}
                </li>
              ))}
            </ul>
          )}
        </DetailSection>
        <DetailSection
          title="Exclusions"
        >
          {pkg.exclusions.length === 0 ? (
            <TabEmpty title="No exclusions listed" />
          ) : (
            <ul className={UI_STACK.sm}>
              {pkg.exclusions.map((e) => (
                <li
                  key={e}
                  className={`${UI_TEXT.body} flex items-start gap-2`}
                >
                  <XCircle className={cn(UI_ICON.lead, "text-destructive")} />{" "}
                  {e}
                </li>
              ))}
            </ul>
          )}
        </DetailSection>
      </div>

      <DetailSection title="Included Services">
        {pkg.included_services.length === 0 ? (
          <TabEmpty title="No included services listed" />
        ) : (
          <div className={UI_ROW.actions}>
            {pkg.included_services.map((s) => (
              <Badge key={s} variant="outline" className={UI_TEXT.label}>
                {s}
              </Badge>
            ))}
          </div>
        )}
      </DetailSection>
    </div>
  );
}
