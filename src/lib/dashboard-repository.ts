import type { DatabaseSync } from "node:sqlite";
import { buildDashboardSummary, type DashboardSummary } from "@/lib/dashboard";
import { getDb } from "@/lib/db";
import { getExchangeRates } from "@/lib/exchange-rates";
import { getTodayCivilDate } from "@/lib/expenses";
import { listFixedExpenses } from "@/lib/expenses-repository";
import { getGoalBalancesMap, listGoals } from "@/lib/goals-repository";

export function getDashboardSummary(
  db: DatabaseSync = getDb(),
  referenceDate: string | Date = getTodayCivilDate(),
): DashboardSummary {
  const expenses = listFixedExpenses(db);
  const exchangeRates = getExchangeRates(db);
  const goals = listGoals(db);
  const goalBalancesById = getGoalBalancesMap(db);

  return buildDashboardSummary({
    expenses,
    exchangeRates,
    goals,
    goalBalancesById,
    referenceDate,
  });
}
