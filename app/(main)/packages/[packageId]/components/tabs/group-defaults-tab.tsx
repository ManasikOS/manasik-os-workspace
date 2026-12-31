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

export default function GroupDefaultsTab({ pkg }: { pkg: PackageRow }) {
  return (
    <div className={UI_STACK.page}>
      <DetailSection title="Group Creation Defaults">
        <FieldGrid>
          <Field
            label="Default Group Capacity"
            value={pkg.default_group_capacity}
          />
          <Field
            label="Default Group Status"
            value={pkg.default_group_status}
          />
        </FieldGrid>
      </DetailSection>

      <DetailSection title="Readiness Checklist">
        {pkg.group_readiness_checklist.length === 0 ? (
          <TabEmpty title="No readiness checklist items defined" />
        ) : (
          <RowList>
            {pkg.group_readiness_checklist.map((r) => (
              <Row
                key={r.id}
                title={r.label}
                meta={r.dueTiming}
                aside={
                  <Badge variant="outline" className={UI_TEXT.micro}>
                    {r.responsibleRole}
                  </Badge>
                }
              />
            ))}
          </RowList>
        )}
      </DetailSection>
    </div>
  );
}
