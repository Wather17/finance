import {
  diffCivilDays,
  enrichFixedExpense,
  getTodayCivilDate,
  normalizeReferenceDate,
  summarizeFixedExpenses,
  SUPPORTED_CURRENCIES,
  type BillingCycle,
  type Currency,
  type ExchangeRates,
  type FixedExpenseRecord,
  type FixedExpensesSummary,
} from "@/lib/expenses";
import {
  computeRemainingToTargetCents,
  enrichGoal,
  summarizeGoals,
  type GoalRecord,
  type GoalWithDerived,
} from "@/lib/goals";
import { computeIncomeSummary, type IncomeSummary } from "@/lib/income";

export const DEFAULT_UPCOMING_DAYS_WINDOW = 30;
export const DEFAULT_URGENT_DAYS_THRESHOLD = 7;

export interface UpcomingDueExpense {
  id: number;
  name: string;
  amount_cents: number;
  currency: Currency;
  billing_cycle: BillingCycle;
  monthly_brl_cents: number;
  due_date: string;
  days_until_due: number;
  is_urgent: boolean;
}

export interface EmergencyFundDashboardBlock {
  count: number;
  total_balance_cents: number;
  total_target_cents: number;
  remaining_to_target_cents: number;
  progress_percent: number;
  months_covered: number | null;
  planned_monthly_contribution_cents: number;
  estimated_months_to_target: number | null;
  has_fixed_expenses: boolean;
}

export interface DashboardSummary {
  reference_date: string;
  exchange_rates: ExchangeRates;
  fixed_costs: FixedExpensesSummary;
  has_foreign_currency_expenses: boolean;
  upcoming_due_expenses: UpcomingDueExpense[];
  emergency_fund: EmergencyFundDashboardBlock;
  income_summary: IncomeSummary;
  goals: {
    count: number;
    total_balance_cents: number;
    items: GoalWithDerived[];
  };
}

export interface BuildDashboardSummaryInput {
  expenses: ReadonlyArray<FixedExpenseRecord>;
  exchangeRates: ExchangeRates;
  goals: ReadonlyArray<GoalRecord>;
  goalBalancesById: ReadonlyMap<number, number> | Readonly<Record<number, number>>;
  monthlyNetIncomeCents?: number | null;
  plannedContributionsCents?: number;
  referenceDate?: string | Date;
  upcomingDaysWindow?: number;
  urgentDaysThreshold?: number;
}

function readBalance(
  balances: ReadonlyMap<number, number> | Readonly<Record<number, number>>,
  goalId: number,
): number {
  if (balances instanceof Map) {
    return balances.get(goalId) ?? 0;
  }
  const record = balances as Readonly<Record<number, number>>;
  return record[goalId] ?? 0;
}

function formatNormalizedDate(date: {
  year: number;
  month: number;
  day: number;
}): string {
  const y = String(date.year).padStart(4, "0");
  const m = String(date.month).padStart(2, "0");
  const d = String(date.day).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/**
 * Pure dashboard aggregator combining active fixed expenses, upcoming due dates
 * within 0..30 days, emergency fund coverage, and all goals summaries.
 */
export function buildDashboardSummary({
  expenses,
  exchangeRates,
  goals,
  goalBalancesById,
  monthlyNetIncomeCents = null,
  plannedContributionsCents,
  referenceDate = getTodayCivilDate(),
  upcomingDaysWindow = DEFAULT_UPCOMING_DAYS_WINDOW,
  urgentDaysThreshold = DEFAULT_URGENT_DAYS_THRESHOLD,
}: BuildDashboardSummaryInput): DashboardSummary {
  const normalizedRef = formatNormalizedDate(
    normalizeReferenceDate(referenceDate),
  );

  const expensesList = [...expenses];
  const fixedCosts = summarizeFixedExpenses(expensesList, exchangeRates);

  const hasForeignCurrencyExpenses = SUPPORTED_CURRENCIES.some(
    (currency) =>
      currency !== "BRL" &&
      fixedCosts.subtotals_by_currency[currency].active_count > 0,
  );

  const upcomingDueExpenses: UpcomingDueExpense[] = [];
  for (const expense of expensesList) {
    if (expense.status !== "active") {
      continue;
    }

    const enriched = enrichFixedExpense(expense, exchangeRates, normalizedRef);
    const daysUntilDue = diffCivilDays(
      normalizedRef,
      enriched.computed_next_due_date,
    );

    if (daysUntilDue >= 0 && daysUntilDue <= upcomingDaysWindow) {
      upcomingDueExpenses.push({
        id: enriched.id,
        name: enriched.name,
        amount_cents: enriched.amount_cents,
        currency: enriched.currency,
        billing_cycle: enriched.billing_cycle,
        monthly_brl_cents: enriched.monthly_brl_cents,
        due_date: enriched.computed_next_due_date,
        days_until_due: daysUntilDue,
        is_urgent: daysUntilDue <= urgentDaysThreshold,
      });
    }
  }

  upcomingDueExpenses.sort((a, b) => {
    if (a.days_until_due !== b.days_until_due) {
      return a.days_until_due - b.days_until_due;
    }
    return a.name.localeCompare(b.name, "pt-BR") || a.id - b.id;
  });

  const enrichedGoals = goals.map((goal) =>
    enrichGoal(
      goal,
      readBalance(goalBalancesById, goal.id),
      fixedCosts.total_monthly_brl_cents,
    ),
  );

  const goalsSummary = summarizeGoals(
    enrichedGoals,
    fixedCosts.total_monthly_brl_cents,
  );

  const effectivePlannedContributionsCents =
    plannedContributionsCents ??
    goalsSummary.total_planned_monthly_contribution_cents;

  const incomeSummary = computeIncomeSummary({
    monthlyNetIncomeCents,
    fixedCostsBrlCents: fixedCosts.total_monthly_brl_cents,
    plannedContributionsCents: effectivePlannedContributionsCents,
  });

  return {
    reference_date: normalizedRef,
    exchange_rates: {
      USD: exchangeRates.USD,
      EUR: exchangeRates.EUR,
    },
    fixed_costs: fixedCosts,
    has_foreign_currency_expenses: hasForeignCurrencyExpenses,
    upcoming_due_expenses: upcomingDueExpenses,
    emergency_fund: {
      count: goalsSummary.emergency_fund_count,
      total_balance_cents: goalsSummary.emergency_fund_balance_cents,
      total_target_cents: goalsSummary.emergency_fund_target_cents,
      remaining_to_target_cents: computeRemainingToTargetCents(
        goalsSummary.emergency_fund_balance_cents,
        goalsSummary.emergency_fund_target_cents,
      ),
      progress_percent: goalsSummary.emergency_fund_progress_percent,
      months_covered: goalsSummary.emergency_fund_months_covered,
      planned_monthly_contribution_cents:
        goalsSummary.emergency_fund_planned_contribution_cents,
      estimated_months_to_target: goalsSummary.emergency_fund_estimated_months,
      has_fixed_expenses: fixedCosts.total_monthly_brl_cents > 0,
    },
    income_summary: incomeSummary,
    goals: {
      count: goalsSummary.goals_count,
      total_balance_cents: goalsSummary.total_balance_cents,
      items: enrichedGoals,
    },
  };
}
