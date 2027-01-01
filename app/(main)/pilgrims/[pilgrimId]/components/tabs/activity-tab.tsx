"use client";

import { useLocale } from "next-intl";
import { useDataLabel } from "@/lib/i18n/use-data-label";
import { EmptyState, ToneBadge } from "@/components/ui/tone-badge";
import React from "react";

import type { PilgrimProfile } from "../../../types";

import { ActorChip } from "@/components/ui/copilot-mark";
import {
  DetailSection,
  Row,
  RowList,
} from "@/components/shared/detail-field";

function formatWhen(iso: string, locale: string, todayLabel: string): string {
  const date = new Date(iso);
  const today = new Date();
  const isToday = date.toDateString() === today.toDateString();
  const time = date.toLocaleTimeString(locale === "ar" ? "ar-u-nu-latn" : "en-US", { hour: "numeric", minute: "2-digit" });
  if (isToday) return `${todayLabel} · ${time}`;
  return `${date.toLocaleDateString(locale === "ar" ? "ar-u-nu-latn" : "en-US", { month: "short", day: "numeric" })} · ${time}`;
}

export default function ActivityTab({ profile }: { profile: PilgrimProfile }) {
  const say = useDataLabel();
  const locale = useLocale();
  if (profile.activity.length === 0) {
    return <EmptyState title={say("No activity yet")} description={say("Every document, visa, payment and status change for this person will appear here.")} />;
  }

  return (
    <DetailSection title={say("Activity")}>
      <RowList>
        {profile.activity.map((entry) => (
          <Row
            key={entry.id}
            title={entry.message}
            meta={
              <>
                {formatWhen(entry.createdAt, locale, say("Today"))} · {say("by")}{" "}
                <ActorChip name={entry.actorName} inline />
              </>
            }
            aside={
              entry.isSensitive && (
                <ToneBadge tone="warning" label={say("Sensitive")} />
              )
            }
          />
        ))}
      </RowList>
    </DetailSection>
  );
}
