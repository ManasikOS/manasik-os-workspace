import { describe, expect, it } from "vitest";

import type { OperationsTaskItem } from "@/lib/types/operations";

import { applyTaskSavedView } from "./utils";

const task = (id: string, status: string, dueAt: string) => ({ id, status, dueAt }) as OperationsTaskItem;
// 20:00 UTC on 1 December is already 2 December in Colombo.
const NOW = "2026-12-01T20:00:00Z";

describe("applyTaskSavedView", () => {
  it("lists what was completed this week, whatever its due date", () => {
    const tasks = [task("late", "COMPLETE", "2026-09-01T00:00:00Z"), task("old", "COMPLETE", "2026-12-01T00:00:00Z")];
    expect(applyTaskSavedView(tasks, "Completed This Week", null, NOW, ["late"]).map((t) => t.id)).toEqual(["late"]);
  });

  it("uses the Colombo day for Due Today", () => {
    const tasks = [task("today", "OPEN", "2026-12-02T10:00:00Z"), task("tomorrow", "OPEN", "2026-12-03T10:00:00Z")];
    expect(applyTaskSavedView(tasks, "Due Today", null, NOW, []).map((t) => t.id)).toEqual(["today"]);
  });
});
