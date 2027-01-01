"use client";

import { useTranslations } from "next-intl";
import { UI_ICON, UI_TEXT } from "@/design-tokens";
import Link from "next/link";
import { useState, useTransition } from "react";
import { Check, Loader2 } from "lucide-react";

import { updateOperationsTaskStatusAction } from "@/app/(main)/operations/actions";
import { Tabs, TabsList, TabsTrigger } from "@/components/animate-ui/components/animate/tabs";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { EmptyState } from "@/components/ui/tone-badge";
import type { MyDayData, MyDayTask } from "@/lib/types/dashboard";

import { cn } from "@/lib/utils";

import DashboardCard from "./dashboard-card";

type MyDayTab = "overdue" | "due-today" | "upcoming";

/** The signed-in person's own tasks, completable in place. */
export default function MyDay({ data }: { data: MyDayData }) {
  const t = useTranslations("dashboard.myDay");
  const [tab, setTab] = useState<MyDayTab>(data.overdue.length > 0 ? "overdue" : "due-today");
  const [completingId, setCompletingId] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function complete(task: MyDayTask) {
    setCompletingId(task.id);
    startTransition(async () => {
      const result = await updateOperationsTaskStatusAction({ id: task.id, departureGroupId: task.groupId, status: "COMPLETE" });
      setCompletingId(null);
      toast.add(
        result.ok
          ? { title: t("completed"), description: task.title }
          : { title: t("failed"), description: result.error },
      );
    });
  }

  const lists: Record<MyDayTab, MyDayTask[]> = { overdue: data.overdue, "due-today": data.dueToday, upcoming: data.upcoming };
  const tabs: { id: MyDayTab; label: string }[] = [
    { id: "overdue", label: t("overdue") },
    { id: "due-today", label: t("today") },
    { id: "upcoming", label: t("upcoming") },
  ];
  const rows = lists[tab];

  return (
    <DashboardCard title={t("title")} description={t("description")} href="/operations">
      <Tabs value={tab} onValueChange={(next) => setTab(next as MyDayTab)}>
        <TabsList>
          {tabs.map((item) => (
            <TabsTrigger key={item.id} value={item.id}>
              {item.label} {lists[item.id].length > 0 ? `(${lists[item.id].length})` : ""}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      {rows.length === 0 ? (
        <EmptyState title={t("none")} description={t("noneDescription")} />
      ) : (
        <ul className="flex max-h-80 flex-col divide-y divide-border/40 overflow-y-auto custom-scroll">
          {rows.map((task) => (
            <li key={task.id} className="flex items-center justify-between gap-3 py-2.5">
              <div className="min-w-0">
                <Link href={`/departure-groups/${task.groupId}?tab=guide`} className={cn(UI_TEXT.label, "block wrap-anywhere hover:underline")}>
                  {task.title}
                </Link>
                <span className={cn(UI_TEXT.micro, "block")}>
                  {task.groupName}
                  {task.daysUntilDeparture !== null &&
                    ` · ${task.daysUntilDeparture < 0 ? t("departed") : t("days", { count: task.daysUntilDeparture })}`}{" "}
                  · {task.dueLabel}
                </span>
              </div>
              <Button variant="outline" size="xs" disabled={isPending && completingId === task.id} onClick={() => complete(task)}>
                {isPending && completingId === task.id ? <Loader2 className={cn(UI_ICON.sm, "animate-spin")} /> : <Check className={UI_ICON.sm} />}
                {t("complete")}
              </Button>
            </li>
          ))}
        </ul>
      )}

      {data.unassignedCount !== null && data.unassignedCount > 0 && (
        <Link href="/operations" className={cn(UI_TEXT.meta, "hover:text-foreground")}>
          {t("unassigned", { count: data.unassignedCount })}
        </Link>
      )}
    </DashboardCard>
  );
}
