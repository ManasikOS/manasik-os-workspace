"use client";

import { FilterMenu } from "@/components/data-table/filter-menu";
import { useTableFilters } from "../../use-table-filters";
import { Button } from "@/components/ui/button";
import { Plus } from "lucide-react";
import React, { useDeferredValue, useEffect, useMemo, useState } from "react";

import { useOperations } from "../../operations-store";
import {
  ALL,
  EMPTY_TASK_FILTERS,
  TASK_SAVED_VIEWS,
  type OperationsTaskItem,
  type TaskFilters,
  type TaskSavedView,
} from "../../types";
import {
  DEFAULT_TASK_SORT,
  TASK_CATEGORY_LABELS,
  TASK_STATUS_LABELS,
  applyTaskSavedView,
  matchesTaskFilters,
  matchesTaskSearch,
  sortTasks,
  type TaskSort,
} from "../../utils";
import { buildTaskColumns } from "../../operations-table/task-columns";
import { DataTable } from "@/components/data-table/data-table";
import SectionHeading from "@/components/shared/section-heading";
import CreateTaskDialog from "../create-task-dialog";
import ReassignTaskDialog from "../reassign-task-dialog";
import TaskBulkActionsBar from "../task-bulk-actions-bar";
import TaskDrawer from "../task-drawer";
import { updateOperationsTaskStatusAction } from "../../actions";
import { toast } from "@/components/ui/toast";
import { useProgressRouter as useRouter } from "@/hooks/use-progress-router";
import { UI_STACK } from "@/design-tokens";

interface TasksTabProps {
  initialView: string | null;
  onConsumeFilter: () => void;
}

const isSavedView = (value: string): value is TaskSavedView => (TASK_SAVED_VIEWS as readonly string[]).includes(value);

/** The shared work queue for Operations, Visa, Finance, Guides and Marketing
 *  handovers — cross-group, unlike the Departure Group page's own task list. */
const TasksTab = ({ initialView, onConsumeFilter }: TasksTabProps) => {
  const router = useRouter();
  const { snapshot, currentStaffName, can, recentlyCompletedTaskIds } = useOperations();

  const [searchInput, setSearchInput] = useState("");
  const search = useDeferredValue(searchInput);
  const { filters, setFilter, clearFilters } = useTableFilters<TaskFilters & { view: string }>(
    "tasks",
    { ...EMPTY_TASK_FILTERS, view: initialView && isSavedView(initialView) ? initialView : ALL },
    initialView !== null,
  );
  const savedView: TaskSavedView = isSavedView(filters.view) ? filters.view : "All";
  const [sort, setSort] = useState<TaskSort>(DEFAULT_TASK_SORT);
  const [drawerTaskId, setDrawerTaskId] = useState<string | null>(null);
  const drawerTask = snapshot.tasks.find((t) => t.id === drawerTaskId) ?? null;
  const [reassignTarget, setReassignTarget] = useState<OperationsTaskItem | null>(null);
  const [createOpen, setCreateOpen] = useState(false);

  useEffect(() => {
    onConsumeFilter();
    // Runs once on mount only — the parent remounts this tab on every switch.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const groupOptions = useMemo(
    () => [...new Map(snapshot.tasks.map((t) => [t.groupId, t.groupName])).entries()].map(([value, label]) => ({ value, label })),
    [snapshot.tasks],
  );
  const ownerOptions = useMemo(
    () => [...new Set(snapshot.tasks.map((t) => t.ownerName).filter((n): n is string => !!n))].map((n) => ({ value: n, label: n })),
    [snapshot.tasks],
  );

  const filtered = useMemo(() => {
    const viewed = applyTaskSavedView(snapshot.tasks, savedView, currentStaffName, snapshot.nowIso, recentlyCompletedTaskIds);
    return viewed.filter((t) => matchesTaskFilters(t, filters) && matchesTaskSearch(t, search));
  }, [snapshot.tasks, savedView, filters, search, currentStaffName, snapshot.nowIso, recentlyCompletedTaskIds]);

  const sorted = useMemo(() => sortTasks(filtered, sort, snapshot.nowIso), [filtered, sort, snapshot.nowIso]);

  const columns = useMemo(
    () =>
      buildTaskColumns(
        sort,
        (s) => setSort(s as TaskSort),
        {
          onOpen: (item) => setDrawerTaskId(item.id),
          onComplete: async (item) => {
            const result = await updateOperationsTaskStatusAction({ id: item.id, departureGroupId: item.groupId, status: "COMPLETE" });
            if (!result.ok) {
              toast.add({ title: "Could not complete task", description: result.error });
              return;
            }
            toast.add({ title: "Task marked complete" });
          },
          onReassign: (item) => setReassignTarget(item),
        },
        snapshot.nowIso,
        can.bulkUpdateTasks,
      ),
    [sort, snapshot.nowIso, can.bulkUpdateTasks],
  );

  return (
    <div className={UI_STACK.card}>
      <DataTable
        heading={
          <SectionHeading
            title="Operational Tasks"
            act={
              can.createTask && (
                <Button variant="secondary" size="sm" onClick={() => setCreateOpen(true)}>
                  <Plus /> Create Task
                </Button>
              )
            }
          />
        }
        columns={columns}
        data={sorted}
        getRowId={(row) => row.id}
        search={search}
        onSearchChange={setSearchInput}
        searchPlaceholder="Search task title, owner, departure group…"
        toolbar={
          <FilterMenu
            groups={[
              { key: "view", label: "View", value: filters.view, options: TASK_SAVED_VIEWS.filter((v) => v !== "All").map((v) => ({ value: v, label: v })) },
              { key: "groupId", label: "Departure Group", value: filters.groupId, options: groupOptions },
              { key: "status", label: "Status", value: filters.status, options: Object.entries(TASK_STATUS_LABELS).map(([value, label]) => ({ value, label })) },
              { key: "category", label: "Category", value: filters.category, options: Object.entries(TASK_CATEGORY_LABELS).map(([value, label]) => ({ value, label })) },
              { key: "owner", label: "Owner", value: filters.owner, options: ownerOptions },
            ]}
            onChange={(key, value) => setFilter(key, value)}
            onClear={clearFilters}
          />
        }
        onRowClick={(item) => setDrawerTaskId(item.id)}
        resetPageToken={`${savedView}-${search}-${JSON.stringify(filters)}`}
        sort={{ field: sort.field, direction: sort.direction }}
        sortFieldByColumnId={{ group: "group", due: "dueAt", priority: "priority" }}
        enableRowSelection={can.bulkUpdateTasks}
        bulkBar={
          can.bulkUpdateTasks || can.reassignTask
            ? (selected, clear) => <TaskBulkActionsBar selected={selected} clear={clear} can={can} />
            : undefined
        }
      />

      <TaskDrawer task={drawerTask} open={drawerTask !== null} onClose={() => setDrawerTaskId(null)} can={can} />
      <ReassignTaskDialog
        taskRefs={reassignTarget ? [{ id: reassignTarget.id, departureGroupId: reassignTarget.groupId }] : []}
        itemsLabel={reassignTarget?.title ?? ""}
        currentOwnerName={reassignTarget?.ownerName}
        open={reassignTarget !== null}
        onClose={() => {
          setReassignTarget(null);
          router.refresh();
        }}
      />
      {can.createTask && <CreateTaskDialog open={createOpen} onClose={() => setCreateOpen(false)} />}
    </div>
  );
};

export default TasksTab;
