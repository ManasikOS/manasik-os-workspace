"use client";

import { KpiCard, KpiRow } from "@/components/data-table/kpi-card";
import type { DocumentKpis } from "../types";
import type { DocumentQueue } from "../types";
import { CalendarClock, Clock, FileX, Flag, TriangleAlert, type LucideIcon } from "lucide-react";
import { UI_ICON } from "@/design-tokens";

interface DocumentsMetricsProps {
  kpis: DocumentKpis;
  activeQueue: DocumentQueue;
  onQueueChange: (queue: DocumentQueue) => void;
  readOnly: boolean;
}

/** Five KPI cards, each a quick filter into the matching work-queue tab.
 *  CEO gets the same five as plain, non-clickable cards. */
const DocumentsMetrics = ({
  kpis,
  activeQueue,
  onQueueChange,
  readOnly,
}: DocumentsMetricsProps) => {
  const across = (count: number) => `Across ${count} pilgrim${count === 1 ? "" : "s"}`;

  const cards: {
    title: string;
    icon: LucideIcon;
    value: number;
    desc: string;
    queue: DocumentQueue;
  }[] = [
    {
      title: "Missing Docs",
      icon: FileX,
      value: kpis.missingDocuments,
      desc: across(kpis.missingPilgrims),
      queue: "Missing",
    },
    {
      title: "Awaiting Review",
      icon: Clock,
      value: kpis.awaitingReview,
      desc: across(kpis.awaitingReviewPilgrims),
      queue: "Awaiting Review",
    },
    {
      title: "AI Flagged",
      icon: Flag,
      value: kpis.aiFlagged,
      desc: across(kpis.aiFlaggedPilgrims),
      queue: "AI Flagged",
    },
    {
      title: "Expiring Soon",
      icon: CalendarClock,
      value: kpis.expiringSoon,
      desc: across(kpis.expiringPilgrims),
      queue: "Expiring Soon",
    },
    {
      title: "Groups At Risk",
      icon: TriangleAlert,
      value: kpis.groupsAtRisk,
      desc: "Departure readiness blocked",
      queue: "By Group",
    },
  ];

  return (
    <KpiRow columns={5}>
      {cards.map((card) => (
        <KpiCard
          key={card.title}
          icon={<card.icon className={UI_ICON.mdMuted} />}
          title={card.title}
          value={String(card.value)}
          desc={card.desc}
          selected={activeQueue === card.queue}
          onSelect={
            readOnly
              ? undefined
              : () => onQueueChange(activeQueue === card.queue ? "All Documents" : card.queue)
          }
        />
      ))}
    </KpiRow>
  );
};

export default DocumentsMetrics;
