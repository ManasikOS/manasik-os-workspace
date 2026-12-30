import { describe, expect, it } from "vitest";

import type { OperationsTaskItem } from "@/lib/types/operations";

import { scoreTaskPriority, taskPriorityLabel } from "./operations";

const NOW = "2026-12-30T00:00:00Z";
const overdue = (status: OperationsTaskItem["status"]) =>
  ({
    status,
    category: "OPERATIONS",
    dueAt: "2026-09-01T00:00:00Z",
    daysUntilDeparture: -28,
    ownerName: null,
  }) as OperationsTaskItem;

describe("task priority", () => {
  it("is critical for an unassigned overdue task", () => {
    expect(taskPriorityLabel(overdue("OVERDUE"), NOW)).toBe("Critical");
  });

  it("drops to nothing once the task is complete", () => {
    expect(scoreTaskPriority(overdue("COMPLETE"), NOW)).toBe(0);
    expect(taskPriorityLabel(overdue("COMPLETE"), NOW)).toBe("Low");
  });
});
