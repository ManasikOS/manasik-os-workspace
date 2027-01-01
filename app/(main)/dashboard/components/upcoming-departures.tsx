import { useTranslations } from "next-intl";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/tone-badge";
import { UI_STACK, UI_TEXT } from "@/design-tokens";
import type { UpcomingDepartureGroup } from "@/lib/types/dashboard";
import { TONE_BAR } from "@/lib/ui/tone";
import { cn } from "@/lib/utils";

import DashboardCard from "./dashboard-card";

/** Booked seats against capacity, labelled, so one departure needs no chart. */
export function SeatBar({ booked, capacity }: { booked: number; capacity: number }) {
  const t = useTranslations("dashboard.departures");
  const percent = capacity > 0 ? Math.min(100, Math.round((booked / capacity) * 100)) : 0;
  return (
    <div className="flex items-center gap-3">
      <div className="h-1.5 min-w-16 flex-1 overflow-hidden rounded-full bg-muted">
        <div className={cn("h-full rounded-full", TONE_BAR.brand)} style={{ width: `${percent}%` }} />
      </div>
      <span className={cn(UI_TEXT.number, "shrink-0 tabular-nums")}>
        {t("seats", { booked, capacity })}
      </span>
    </div>
  );
}

function readinessLine({ pilgrimCount, readiness }: UpcomingDepartureGroup, t: ReturnType<typeof useTranslations<"dashboard.departures">>): string {
  if (pilgrimCount === 0) return t("noTravellers");
  const { documents, visas, overdueBookings } = readiness;
  return [
    t("documents", { done: documents.completed, total: documents.total }),
    t("visas", { done: visas.completed, total: visas.total }),
    overdueBookings === null
      ? null
      : overdueBookings === 0
        ? t("noOverdue")
        : t("bookingsOverdue", { count: overdueBookings }),
  ]
    .filter(Boolean)
    .join(" · ");
}

function GroupRow({ group }: { group: UpcomingDepartureGroup }) {
  const t = useTranslations("dashboard.departures");
  const tDashboard = useTranslations("dashboard");
  return (
    <li className="flex gap-4 py-3 first:pt-0 last:pb-0">
      <div className="w-24 shrink-0">
        <p className={UI_TEXT.bodyStrong}>{group.departureLabel}</p>
        <p className={UI_TEXT.meta}>{group.countdownLabel}</p>
      </div>
      <div className={cn(UI_STACK.sm, "min-w-0 flex-1")}>
        <Link href={group.destination} className={cn(UI_TEXT.emphasis, "hover:underline")}>
          {group.name}
        </Link>
        <SeatBar booked={group.bookedSeats} capacity={group.totalCapacity} />
        {group.blocker && (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className={cn(UI_TEXT.meta, "min-w-0")}>
              <span className="text-foreground">{group.blocker.problem}</span>
              {group.blocker.deadline && ` · ${group.blocker.deadline}`} · {group.blocker.owner ?? tDashboard("noOwner")}
            </p>
            <Button variant="outline" size="xs" className="w-44" nativeButton={false} render={<Link href={group.blocker.href} />}>
              {group.blocker.action}
            </Button>
          </div>
        )}
        <p className={cn(UI_TEXT.meta, "tabular-nums")}>{readinessLine(group, t)}</p>
      </div>
    </li>
  );
}

/** The next departures, soonest first; passed dates are kept apart with the step that settles them. */
export default function UpcomingDepartures({ groups }: { groups: UpcomingDepartureGroup[] }) {
  const t = useTranslations("dashboard.departures");
  const upcoming = groups.filter((group) => !group.datePassed);
  const passed = groups.filter((group) => group.datePassed);

  return (
    <DashboardCard title={t("title")} description={t("description")} href="/departure-groups">
      {upcoming.length === 0 ? (
        <EmptyState title={t("none")} description={t("noneDescription")} />
      ) : (
        <ul className="flex flex-col divide-y divide-border/40">
          {upcoming.map((group) => (
            <GroupRow key={group.id} group={group} />
          ))}
        </ul>
      )}
      {passed.length > 0 && (
        <div className={cn(UI_STACK.sm, "border-t border-border/40 pt-4")}>
          <p className={UI_TEXT.labelMuted}>{t("review")}</p>
          <ul className="flex flex-col divide-y divide-border/40">
            {passed.map((group) => (
              <li key={group.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span className="min-w-0">
                  <span className={cn(UI_TEXT.label, "block truncate")}>{group.name}</span>
                  <span className={UI_TEXT.meta}>{t("passed", { date: group.departureLabel })}</span>
                </span>
                <Button variant="outline" size="xs" className="w-44" nativeButton={false} render={<Link href={group.destination} />}>
                  {t("record")}
                </Button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </DashboardCard>
  );
}
