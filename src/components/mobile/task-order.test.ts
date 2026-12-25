import { describe, expect, it } from "vitest";
import type { FarmTaskItem } from "@/server/farmer/records";
import { groupTasks, remainingTasks, weekTasks } from "./task-order";

const now = new Date(2026, 11, 13, 10, 0); // 13 Dec 2026, local time
const task = (id: string, over: Partial<FarmTaskItem>): FarmTaskItem => ({
  id, title: id, dueDate: null, isCompleted: false, createdAt: "2026-12-01T00:00:00.000Z", completedAt: null, ...over,
});
const tasks = [
  task("later", { dueDate: "2026-12-20" }),
  task("today", { dueDate: "2026-12-13" }),
  task("overdueOld", { dueDate: "2026-12-01" }),
  task("overdueNew", { dueDate: "2026-12-10" }),
  task("undatedOld", { createdAt: "2026-12-02T00:00:00.000Z" }),
  task("undatedNew", { createdAt: "2026-12-12T00:00:00.000Z" }),
  task("doneEarly", { isCompleted: true, completedAt: "2026-12-05T00:00:00.000Z" }),
  task("doneLate", { isCompleted: true, dueDate: "2026-12-30", completedAt: "2026-12-12T00:00:00.000Z" }),
];
const ids = (list: FarmTaskItem[]) => list.map((item) => item.id);

describe("task ordering", () => {
  it("puts the least time left first, then undated tasks newest first", () => {
    expect(ids(remainingTasks(tasks))).toEqual(["overdueOld", "overdueNew", "today", "later", "undatedNew", "undatedOld"]);
  });

  it("splits the Tasks window into its four sections", () => {
    const groups = groupTasks(tasks, now);
    expect(ids(groups.timeRemaining)).toEqual(["today", "later"]);
    expect(ids(groups.timedOut)).toEqual(["overdueOld", "overdueNew"]);
    expect(ids(groups.others)).toEqual(["undatedNew", "undatedOld"]);
    expect(ids(groups.completed)).toEqual(["doneLate", "doneEarly"]);
  });

  it("counts this week's tasks plus overdue ones in the weekly ratio", () => {
    const extra = [
      task("overdueDoneThisWeek", { dueDate: "2026-12-05", isCompleted: true, completedAt: new Date(2026, 11, 12, 9).toISOString() }),
      task("overdueDoneBefore", { dueDate: "2026-12-05", isCompleted: true, completedAt: new Date(2026, 11, 6, 9).toISOString() }),
    ];
    // The week of 13 Dec 2026 runs Sat 12 to Fri 18 Dec.
    expect(ids(weekTasks([...tasks, ...extra], now))).toEqual(["today", "overdueOld", "overdueNew", "overdueDoneThisWeek"]);
  });
});
