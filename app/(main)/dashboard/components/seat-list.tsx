import { useTranslations } from "next-intl";
import Link from "next/link";

import { EmptyState, ToneBadge } from "@/components/ui/tone-badge";
import { UI_STACK, UI_TEXT } from "@/design-tokens";
import type { SeatPacePoint } from "@/lib/data/dashboard/dashboard-pace";
import { TONE_BAR } from "@/lib/ui/tone";
import { cn } from "@/lib/utils";

import DashboardCard from "./dashboard-card";

/** Seats still to sell, by departure. The target is a straight-line planning figure, not a forecast. */
export default function SeatList({ points }: { points: SeatPacePoint[] }) {
  const t = useTranslations("dashboard.seats");
  return (
    <DashboardCard title={t("title")} description={t("description")} href="/departure-groups">
      {points.length === 0 ? (
        <EmptyState title={t("none")} description={t("noneDescription")} />
      ) : (
        <ul className={UI_STACK.card}>
          {points.slice(0, 5).map((point) => (
            <li key={point.groupId} className={UI_STACK.xs}>
              <div className="flex items-center justify-between gap-2">
                <Link href={point.destination} className={cn(UI_TEXT.label, "truncate hover:underline")}>
                  {point.groupName}
                </Link>
                <ToneBadge tone={point.paceTone} label={t(point.paceTone === "success" ? "onTarget" : "belowTarget")} />
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                <div className={cn("h-full rounded-full", TONE_BAR.brand)} style={{ width: `${Math.min(100, point.fillPercent)}%` }} />
              </div>
              <p className={UI_TEXT.meta}>
                {t("line", { fill: point.fillPercent, target: point.expectedFillPercent, days: point.daysUntilDeparture })}
              </p>
            </li>
          ))}
        </ul>
      )}
    </DashboardCard>
  );
}
