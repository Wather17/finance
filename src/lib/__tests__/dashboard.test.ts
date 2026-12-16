import { describe, expect, it } from "vitest";
import { buildDashboardSummary } from "@/lib/dashboard";
import {
  summarizeFixedExpenses,
  type ExchangeRates,
  type FixedExpenseRecord,
} from "@/lib/expenses";
import type { GoalRecord } from "@/lib/goals";

const RATES: ExchangeRates = {
  USD: 5.8,
  EUR: 6.2,
};

function makeExpense(
  overrides: Partial<FixedExpenseRecord> & { id: number; name: string },
): FixedExpenseRecord {
  return {
    amount_cents: 10000,
    currency: "BRL",
    billing_cycle: "monthly",
    due_day: 15,
    next_due_date: null,
    status: "active",
    notes: "",
    created_at: "2026-01-01T00:00:00.000Z",
    updated_at: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

function makeGoal(
  overrides: Partial<GoalRecord> & { id: number; name: string },
): GoalRecord {
  return {
    kind: "emergency_fund",
    target_mode: "months_of_fixed_expenses",
    target_amount_cents: null,
    target_months: 6,
    monthly_contribution_cents: null,
    created_at: "2026-01-01T00:00:00.000Z",
    updated_at: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

describe("buildDashboardSummary", () => {
  it("trata banco completamente vazio sem erros ou NaN", () => {
    const summary = buildDashboardSummary({
      expenses: [],
      exchangeRates: RATES,
      goals: [],
      goalBalancesById: new Map(),
      referenceDate: "2026-03-10",
    });

    expect(summary.reference_date).toBe("2026-03-10");
    expect(summary.fixed_costs.total_monthly_brl_cents).toBe(0);
    expect(summary.fixed_costs.total_annual_brl_cents).toBe(0);
    expect(summary.has_foreign_currency_expenses).toBe(false);
    expect(summary.upcoming_due_expenses).toEqual([]);
    expect(summary.emergency_fund).toEqual({
      count: 0,
      total_balance_cents: 0,
      total_target_cents: 0,
      remaining_to_target_cents: 0,
      progress_percent: 0,
      months_covered: null,
      planned_monthly_contribution_cents: 0,
      estimated_months_to_target: null,
      has_fixed_expenses: false,
    });
    expect(summary.income_summary).toEqual({
      monthly_net_income_cents: null,
      fixed_costs_brl_cents: 0,
      remaining_after_fixed_cents: null,
      planned_contributions_cents: 0,
      free_to_spend_cents: null,
    });
    expect(summary.goals).toEqual({
      count: 0,
      total_balance_cents: 0,
      items: [],
    });
  });

  it("filtra janela de 0..30 dias, destaca <= 7 dias e ignora despesas pausadas", () => {
    // Data de referência: 2026-03-01 (março tem 31 dias)
    const expenses: FixedExpenseRecord[] = [
      makeExpense({
        id: 1,
        name: "Hoje",
        billing_cycle: "monthly",
        due_day: 1, // 2026-03-01 -> 0 dias (urgente)
      }),
      makeExpense({
        id: 2,
        name: "Amanhã",
        billing_cycle: "monthly",
        due_day: 2, // 2026-03-02 -> 1 dia (urgente)
      }),
      makeExpense({
        id: 3,
        name: "Limite 7 dias",
        billing_cycle: "monthly",
        due_day: 8, // 2026-03-08 -> 7 dias (urgente)
      }),
      makeExpense({
        id: 4,
        name: "8 dias",
        billing_cycle: "monthly",
        due_day: 9, // 2026-03-09 -> 8 dias (não urgente)
      }),
      makeExpense({
        id: 5,
        name: "Limite 30 dias",
        billing_cycle: "monthly",
        due_day: 31, // 2026-03-31 -> 30 dias (incluído, não urgente)
      }),
      makeExpense({
        id: 6,
        name: "31 dias fora",
        billing_cycle: "annual",
        due_day: null,
        next_due_date: "2026-04-01", // 31 dias -> fora da janela
      }),
      makeExpense({
        id: 7,
        name: "Pausada hoje",
        billing_cycle: "monthly",
        due_day: 1,
        status: "paused", // ignorada
      }),
    ];

    const summary = buildDashboardSummary({
      expenses,
      exchangeRates: RATES,
      goals: [],
      goalBalancesById: {},
      referenceDate: "2026-03-01",
    });

    expect(summary.upcoming_due_expenses.map((i) => i.name)).toEqual([
      "Hoje",
      "Amanhã",
      "Limite 7 dias",
      "8 dias",
      "Limite 30 dias",
    ]);
    expect(summary.upcoming_due_expenses.map((i) => i.days_until_due)).toEqual([
      0, 1, 7, 8, 30,
    ]);
    expect(summary.upcoming_due_expenses.map((i) => i.is_urgent)).toEqual([
      true,
      true,
      true,
      false,
      false,
    ]);
  });

  it("bate totais com expenses.ts em cenários mistos BRL/USD/EUR e consolida múltiplas reservas", () => {
    const expenses: FixedExpenseRecord[] = [
      makeExpense({
        id: 1,
        name: "Aluguel",
        amount_cents: 150000,
        currency: "BRL",
        billing_cycle: "monthly",
        due_day: 5,
      }),
      makeExpense({
        id: 2,
        name: "Cloud USD",
        amount_cents: 5000, // $50 * 5.80 = R$ 290,00
        currency: "USD",
        billing_cycle: "monthly",
        due_day: 10,
      }),
      makeExpense({
        id: 3,
        name: "Domínio EUR",
        amount_cents: 12000, // 120 EUR / 12 = 10 EUR * 6.20 = R$ 62,00
        currency: "EUR",
        billing_cycle: "annual",
        due_day: null,
        next_due_date: "2026-06-15",
      }),
      makeExpense({
        id: 4,
        name: "Streaming Pausado",
        amount_cents: 5000,
        currency: "BRL",
        billing_cycle: "monthly",
        due_day: 12,
        status: "paused",
      }),
    ];

    const expectedExpensesSummary = summarizeFixedExpenses(expenses, RATES);
    // Total mensal = 150000 + 29000 + 6200 = 185200 (R$ 1.852,00)
    expect(expectedExpensesSummary.total_monthly_brl_cents).toBe(185200);

    const goals: GoalRecord[] = [
      makeGoal({
        id: 10,
        name: "Reserva Banco A",
        kind: "emergency_fund",
        target_mode: "months_of_fixed_expenses",
        target_months: 6,
      }),
      makeGoal({
        id: 11,
        name: "Reserva Tesouro",
        kind: "emergency_fund",
        target_mode: "fixed_amount",
        target_amount_cents: 300000,
        target_months: null,
      }),
      makeGoal({
        id: 12,
        name: "Notebook",
        kind: "custom",
        target_mode: "fixed_amount",
        target_amount_cents: 800000,
        target_months: null,
      }),
    ];

    const balances = new Map<number, number>([
      [10, 429680],
      [11, 200000], // Reserva total = 629680 -> 629680 / 185200 = 3.4 meses
      [12, 400000],
    ]);

    const summary = buildDashboardSummary({
      expenses,
      exchangeRates: RATES,
      goals,
      goalBalancesById: balances,
      referenceDate: "2026-03-01",
    });

    expect(summary.fixed_costs).toEqual(expectedExpensesSummary);
    expect(summary.has_foreign_currency_expenses).toBe(true);
    expect(summary.emergency_fund.count).toBe(2);
    expect(summary.emergency_fund.total_balance_cents).toBe(629680);
    // Meta consolidada: 6 * 185200 (1111200) + 300000 = 1411200
    expect(summary.emergency_fund.total_target_cents).toBe(1411200);
    expect(summary.emergency_fund.months_covered).toBe(3.4);
    expect(summary.emergency_fund.has_fixed_expenses).toBe(true);
    expect(summary.goals.count).toBe(3);
    expect(summary.goals.total_balance_cents).toBe(1029680);
  });

  it("trata reserva existente quando todas as despesas fixas estão pausadas ou ausentes", () => {
    const goals: GoalRecord[] = [
      makeGoal({
        id: 1,
        name: "Reserva",
        kind: "emergency_fund",
        target_mode: "months_of_fixed_expenses",
        target_months: 6,
      }),
    ];

    const summary = buildDashboardSummary({
      expenses: [
        makeExpense({
          id: 1,
          name: "Pausada",
          status: "paused",
        }),
      ],
      exchangeRates: RATES,
      goals,
      goalBalancesById: { 1: 500000 },
      referenceDate: "2026-03-01",
    });

    expect(summary.fixed_costs.total_monthly_brl_cents).toBe(0);
    expect(summary.emergency_fund.total_balance_cents).toBe(500000);
    expect(summary.emergency_fund.total_target_cents).toBe(0);
    expect(summary.emergency_fund.months_covered).toBeNull();
    expect(summary.emergency_fund.has_fixed_expenses).toBe(false);
  });

  it("calcula income_summary com margem positiva, zero e negativa", () => {
    const expenses: FixedExpenseRecord[] = [
      makeExpense({
        id: 1,
        name: "Aluguel",
        amount_cents: 200000,
      }),
    ];

    const positive = buildDashboardSummary({
      expenses,
      exchangeRates: RATES,
      goals: [],
      goalBalancesById: {},
      monthlyNetIncomeCents: 500000,
      plannedContributionsCents: 75000,
      referenceDate: "2026-03-01",
    });

    expect(positive.income_summary).toEqual({
      monthly_net_income_cents: 500000,
      fixed_costs_brl_cents: 200000,
      remaining_after_fixed_cents: 300000,
      planned_contributions_cents: 75000,
      free_to_spend_cents: 225000,
    });

    const zero = buildDashboardSummary({
      expenses,
      exchangeRates: RATES,
      goals: [],
      goalBalancesById: {},
      monthlyNetIncomeCents: 200000,
      referenceDate: "2026-03-01",
    });

    expect(zero.income_summary).toEqual({
      monthly_net_income_cents: 200000,
      fixed_costs_brl_cents: 200000,
      remaining_after_fixed_cents: 0,
      planned_contributions_cents: 0,
      free_to_spend_cents: 0,
    });

    const negative = buildDashboardSummary({
      expenses,
      exchangeRates: RATES,
      goals: [],
      goalBalancesById: {},
      monthlyNetIncomeCents: 150000,
      plannedContributionsCents: 30000,
      referenceDate: "2026-03-01",
    });

    expect(negative.income_summary).toEqual({
      monthly_net_income_cents: 150000,
      fixed_costs_brl_cents: 200000,
      remaining_after_fixed_cents: -50000,
      planned_contributions_cents: 30000,
      free_to_spend_cents: -80000,
    });
  });

  it("deduz aportes planejados das caixinhas em free_to_spend_cents e projeta meses da reserva", () => {
    const expenses: FixedExpenseRecord[] = [
      makeExpense({
        id: 1,
        name: "Aluguel",
        amount_cents: 200000,
      }),
    ];
    const goals: GoalRecord[] = [
      makeGoal({
        id: 1,
        name: "Reserva Principal",
        kind: "emergency_fund",
        target_mode: "months_of_fixed_expenses",
        target_months: 6, // 1.200.000 cents
        monthly_contribution_cents: 150000,
      }),
      makeGoal({
        id: 2,
        name: "Viagem",
        kind: "custom",
        target_mode: "fixed_amount",
        target_amount_cents: 400000,
        target_months: null,
        monthly_contribution_cents: 50000,
      }),
    ];

    const summary = buildDashboardSummary({
      expenses,
      exchangeRates: RATES,
      goals,
      goalBalancesById: { 1: 400000, 2: 100000 },
      monthlyNetIncomeCents: 500000,
      referenceDate: "2026-03-01",
    });

    // Soma dos aportes = 150000 + 50000 = 200000; sobra após fixos = 300000; livre = 100000
    expect(summary.income_summary).toEqual({
      monthly_net_income_cents: 500000,
      fixed_costs_brl_cents: 200000,
      remaining_after_fixed_cents: 300000,
      planned_contributions_cents: 200000,
      free_to_spend_cents: 100000,
    });
    // Reserva: meta 1200000, saldo 400000, déficit 800000 / 150000 = 5.33 -> 6 meses
    expect(summary.emergency_fund.remaining_to_target_cents).toBe(800000);
    expect(summary.emergency_fund.planned_monthly_contribution_cents).toBe(
      150000,
    );
    expect(summary.emergency_fund.estimated_months_to_target).toBe(6);

    // Respeita override explícito quando passado
    const overridden = buildDashboardSummary({
      expenses,
      exchangeRates: RATES,
      goals,
      goalBalancesById: { 1: 400000, 2: 100000 },
      monthlyNetIncomeCents: 500000,
      plannedContributionsCents: 25000,
      referenceDate: "2026-03-01",
    });
    expect(overridden.income_summary.planned_contributions_cents).toBe(25000);
    expect(overridden.income_summary.free_to_spend_cents).toBe(275000);
  });
});
