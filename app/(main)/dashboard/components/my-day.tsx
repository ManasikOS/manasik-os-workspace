"use client";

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
          ? { title: "Task completed", description: task.title }
          : { title: "Could not complete task", description: result.error },
      );
    });
  }

  const lists: Record<MyDayTab, MyDayTask[]> = { overdue: data.overdue, "due-today": data.dueToday, upcoming: data.upcoming };
  const tabs: { id: MyDayTab; label: string }[] = [
    { id: "overdue", label: "Overdue" },
    { id: "due-today", label: "Today" },
    { id: "upcoming", label: "Upcoming" },
  ];
  const rows = lists[tab];

  return (
    <DashboardCard title="My tasks" description="Assigned to you, as of now" href="/operations">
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
        <EmptyState title="Nothing here" description="You're all caught up." />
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
                    (task.daysUntilDeparture < 0 ? " · group has departed" : ` · ${task.daysUntilDeparture} days to departure`)}{" "}
                  · {task.dueLabel}
                </span>
              </div>
              <Button variant="outline" size="xs" disabled={isPending && completingId === task.id} onClick={() => complete(task)}>
                {isPending && completingId === task.id ? <Loader2 className={cn(UI_ICON.sm, "animate-spin")} /> : <Check className={UI_ICON.sm} />}
                Complete
              </Button>
            </li>
          ))}
        </ul>
      )}

      {data.unassignedCount !== null && data.unassignedCount > 0 && (
        <Link href="/operations" className={cn(UI_TEXT.meta, "hover:text-foreground")}>
          {data.unassignedCount} task{data.unassignedCount === 1 ? " has" : "s have"} no owner
        </Link>
      )}
    </DashboardCard>
  );
}
