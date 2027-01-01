"use client";

import { useDataLabel } from "@/lib/i18n/use-data-label";
import React from "react";

import { KpiCard, KpiRow } from "@/components/data-table/kpi-card";
import type {
  DepartureGroupListKpis,
  DepartureGroupSavedView,
} from "../../types";
import { AlertTriangle, PlaneTakeoff, User, Users } from "lucide-react";
import { TONE_TEXT } from "@/lib/ui/tone";
import { cn } from "@/lib/utils";
import { UI_ICON } from "@/design-tokens";

interface DepartureGroupsKPIProps {
  /** Counted over every group, so a card shows what clicking it will list. */
  kpis: DepartureGroupListKpis;
  activeView: DepartureGroupSavedView;
  onSelectView: (view: DepartureGroupSavedView) => void;
}

const DepartureGroupsKPI = ({
  kpis,
  activeView,
  onSelectView,
}: DepartureGroupsKPIProps) => {
  const say = useDataLabel();
  const cards: {
    view: DepartureGroupSavedView;
    title: string;
    value: number;
    desc: string;
    icon: React.ReactNode;
  }[] = [
    {
      view: "Departing in 14 Days",
      title: "Departing in 14 days",
      value: kpis.departingInFourteenDays,
      desc: "Need final checks",
      icon: <PlaneTakeoff className={UI_ICON.mdMuted} />,
    },
    {
      view: "At Risk",
      title: "At-risk groups",
      value: kpis.atRiskGroups,
      desc:
        kpis.atRiskGroups > 0
          ? "Readiness at risk or blocked"
          : "All groups on track",
      icon: <AlertTriangle className={cn("size-4", TONE_TEXT.warning)} />,
    },
    {
      view: "Open for Sale",
      title: "Seats to sell",
      value: kpis.seatsAvailable,
      desc: "Across groups open for sale",
      icon: <User className={UI_ICON.mdMuted} />,
    },
    {
      view: "Preparing",
      title: "Groups preparing",
      value: kpis.groupsPreparing,
      desc: "Not yet ready to depart",
      icon: <Users className={UI_ICON.mdMuted} />,
    },
  ];

  return (
    <KpiRow className="grid-cols-2">
      {cards.map((card) => (
        <KpiCard
          key={card.view}
          title={say(card.title)}
          value={String(card.value)}
          icon={card.icon}
          desc={say(card.desc)}
          selected={activeView === card.view}
          onSelect={() =>
            onSelectView(activeView === card.view ? "All Groups" : card.view)
          }
        />
      ))}
    </KpiRow>
  );
};

export default DepartureGroupsKPI;
