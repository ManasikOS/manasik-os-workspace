"use client";

import { DetailSection, Row, RowList } from "@/components/shared/detail-field";
import { EmptyState } from "@/components/ui/tone-badge";

import { ProgressBar } from "@/app/(main)/departure-groups/components/status-badges";
import type {
  DepartureGroupManifestRow,
  GroupActivityLog,
} from "@/app/(main)/departure-groups/types";
import { formatDateTime } from "@/app/(main)/departure-groups/utils";

export function BookingDocumentsTab({ travellers }: { travellers: DepartureGroupManifestRow[] }) {
  return (
    <DetailSection title="Documents">
      <RowList>
        {travellers.map((traveller) => (
          <Row
            key={traveller.id}
            title={traveller.fullName}
            meta={`${traveller.documentsCompleted} of ${traveller.documentsRequired} completed`}
            aside={
              <div className="w-28 sm:w-48">
                <ProgressBar percent={traveller.documentCompletionPercent} />
              </div>
            }
          />
        ))}
      </RowList>
    </DetailSection>
  );
}

export function BookingActivityTab({ entries }: { entries: GroupActivityLog[] }) {
  return (
    <DetailSection title="Activity">
      {entries.length === 0 ? (
        <EmptyState
          title="No activity yet"
          description="Changes to this booking will be listed here."
        />
      ) : (
        <RowList>
          {entries.map((entry) => (
            <Row
              key={entry.id}
              title={entry.message}
              meta={`${entry.actorName} · ${formatDateTime(entry.createdAt)}`}
            />
          ))}
        </RowList>
      )}
    </DetailSection>
  );
}
