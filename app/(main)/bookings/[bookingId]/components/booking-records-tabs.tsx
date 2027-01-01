"use client";

import { useLocale } from "next-intl";
import { useTranslations } from "next-intl";
import { useDataLabel } from "@/lib/i18n/use-data-label";
import { DetailSection, Row, RowList } from "@/components/shared/detail-field";
import { EmptyState } from "@/components/ui/tone-badge";

import { ProgressBar } from "@/app/(main)/departure-groups/components/status-badges";
import type {
  DepartureGroupManifestRow,
  GroupActivityLog,
} from "@/app/(main)/departure-groups/types";
import { formatDateTime } from "@/app/(main)/departure-groups/utils";

export function BookingDocumentsTab({ travellers }: { travellers: DepartureGroupManifestRow[] }) {
  const td = useTranslations("bookings");
  const say = useDataLabel();
  return (
    <DetailSection title={say("Documents")}>
      <RowList>
        {travellers.map((traveller) => (
          <Row
            key={traveller.id}
            title={traveller.fullName}
            meta={td("documentsDone", { done: traveller.documentsCompleted, total: traveller.documentsRequired })}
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
  const locale = useLocale();
  const say = useDataLabel();
  return (
    <DetailSection title={say("Activity")}>
      {entries.length === 0 ? (
        <EmptyState
          title={say("No activity yet")}
          description={say("Changes to this booking will be listed here.")}
        />
      ) : (
        <RowList>
          {entries.map((entry) => (
            <Row
              key={entry.id}
              title={entry.message}
              meta={`${entry.actorName} · ${formatDateTime(entry.createdAt, locale)}`}
            />
          ))}
        </RowList>
      )}
    </DetailSection>
  );
}
