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
import { UI_ROW, UI_STACK, UI_TEXT } from "@/design-tokens";

export default function RequirementsTab({ pkg }: { pkg: PackageRow }) {
  return (
    <div className={UI_STACK.page}>
      <DetailSection title="Traveller Requirements">
        <FieldGrid>
          <Field
            label="Seat Reservation Rule"
            value={pkg.seat_reservation_rule}
          />
        </FieldGrid>
        {pkg.document_requirements.length === 0 ? (
          <TabEmpty title="No document requirements defined" />
        ) : (
          <RowList>
            {pkg.document_requirements.map((d) => (
              <Row
                key={d.id}
                title={d.name}
                meta={`${d.category} · Verified by ${d.verifiedByRole}`}
                aside={
                  <Badge variant="outline" className={UI_TEXT.micro}>
                    {d.requiredByStage}
                  </Badge>
                }
              />
            ))}
          </RowList>
        )}
      </DetailSection>

      <DetailSection title="Communication Templates">
        {pkg.selected_communication_templates.length === 0 ? (
          <TabEmpty title="No communication templates selected" />
        ) : (
          <div className={UI_ROW.actions}>
            {pkg.selected_communication_templates.map((t) => (
              <Badge key={t} variant="outline" className={UI_TEXT.label}>
                {t}
              </Badge>
            ))}
          </div>
        )}
      </DetailSection>
    </div>
  );
}
