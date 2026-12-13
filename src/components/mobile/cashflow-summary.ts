import type { CashRecord } from "@/server/farmer/records";
import { isoDay } from "./task-order";

/** The previous calendar month as inclusive YYYY-MM-DD bounds (in November, all of October). */
export function previousMonth(now: Date) {
  return {
    start: isoDay(new Date(now.getFullYear(), now.getMonth() - 1, 1)),
    end: isoDay(new Date(now.getFullYear(), now.getMonth(), 0)),
  };
}

/**
 * Last month's result as a return on what was spent: (income − cost) / cost.
 * `percent` is null when nothing was spent, since the ratio has no meaning then.
 */
export function pastMonthSummary(costs: CashRecord[], incomes: CashRecord[], now: Date, topCount = 3) {
  const { start, end } = previousMonth(now);
  const inMonth = (record: CashRecord) => record.recordDate >= start && record.recordDate <= end;
  const monthIncomes = incomes.filter(inMonth);
  const cost = costs.filter(inMonth).reduce((sum, record) => sum + record.amountTaka, 0);
  const income = monthIncomes.reduce((sum, record) => sum + record.amountTaka, 0);
  const net = income - cost;
  return {
    net,
    percent: cost === 0 ? null : Math.round((Math.abs(net) / cost) * 100),
    topIncomes: [...monthIncomes].sort((a, b) => b.amountTaka - a.amountTaka).slice(0, topCount),
  };
}
