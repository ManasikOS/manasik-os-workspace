"use client";

import { EmptyState, ToneBadge } from "@/components/ui/tone-badge";
import React from "react";

import type { PilgrimProfile } from "../../../types";

import { ActorChip } from "@/components/ui/copilot-mark";
import {
  DetailSection,
  Row,
  RowList,
} from "@/components/shared/detail-field";

function formatWhen(iso: string): string {
  const date = new Date(iso);
  const today = new Date();
  const isToday = date.toDateString() === today.toDateString();
  const time = date.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
  if (isToday) return `Today · ${time}`;
  return `${date.toLocaleDateString("en-US", { month: "short", day: "numeric" })} · ${time}`;
}

export default function ActivityTab({ profile }: { profile: PilgrimProfile }) {
  if (profile.activity.length === 0) {
    return <EmptyState title="No activity yet" description="Every document, visa, payment and status change for this person will appear here." />;
  }

  return (
    <DetailSection title="Activity">
      <RowList>
        {profile.activity.map((entry) => (
          <Row
            key={entry.id}
            title={entry.message}
            meta={
              <>
                {formatWhen(entry.createdAt)} · by{" "}
                <ActorChip name={entry.actorName} inline />
              </>
            }
            aside={
              entry.isSensitive && (
                <ToneBadge tone="warning" label="Sensitive" />
              )
            }
          />
        ))}
      </RowList>
    </DetailSection>
  );
}
