import { describe, expect, it } from "vitest";
import {
  computeEffectiveTargetCents,
  computeEstimatedMonthsToTarget,
  computeGoalBalanceCents,
  computeMonthsCovered,
  computeProgressPercent,
  computeRemainingToTargetCents,
  enrichGoal,
  summarizeGoals,
  validateCreateGoal,
  validateCreateGoalTransaction,
  validatePatchGoal,
  type GoalRecord,
} from "@/lib/goals";

function makeGoal(overrides: Partial<GoalRecord> = {}): GoalRecord {
  return {
    id: 1,
    name: "Reserva de Emergência",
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

describe("cálculos puros de caixinhas e reserva", () => {
  it("calcula saldo exclusivamente por SUM(deposit) - SUM(withdraw)", () => {
    expect(computeGoalBalanceCents([])).toBe(0);
    expect(
      computeGoalBalanceCents([
        { type: "deposit", amount_cents: 100000 },
        { type: "deposit", amount_cents: 50000 },
        { type: "withdraw", amount_cents: 25000 },
      ]),
    ).toBe(125000);
  });

  it("calcula effective_target_cents para fixed_amount e months_of_fixed_expenses", () => {
    const fixedGoal = makeGoal({
      kind: "custom",
      target_mode: "fixed_amount",
      target_amount_cents: 450000,
      target_months: null,
    });
    expect(computeEffectiveTargetCents(fixedGoal, 200000)).toBe(450000);
    expect(computeEffectiveTargetCents(fixedGoal, 0)).toBe(450000);

    const monthsGoal = makeGoal({
      target_mode: "months_of_fixed_expenses",
      target_months: 3.5,
    });
    expect(computeEffectiveTargetCents(monthsGoal, 200001)).toBe(700004);
    expect(computeEffectiveTargetCents(monthsGoal, 0)).toBe(0);
  });

  it("trata custo fixo mensal zero sem NaN ou divisão por zero", () => {
    const monthsGoal = makeGoal({
      target_mode: "months_of_fixed_expenses",
      target_months: 6,
    });
    const derived = enrichGoal(monthsGoal, 300000, 0);

    expect(derived.effective_target_cents).toBe(0);
    expect(derived.progress_percent).toBe(0);
    expect(derived.months_covered).toBeNull();
    expect(computeMonthsCovered(300000, 0)).toBeNull();
    expect(computeProgressPercent(300000, 0)).toBe(0);
  });

  it("calcula meses de cobertura com 1 casa decimal e progresso percentual", () => {
    const goal = makeGoal({
      target_mode: "months_of_fixed_expenses",
      target_months: 6,
    });
    // saldo R$ 6.800,00 / custo fixo R$ 2.000,00 = 3.4 meses; meta = R$ 12.000,00 -> 56.7%
    const derived = enrichGoal(goal, 680000, 200000);
    expect(derived.effective_target_cents).toBe(1200000);
    expect(derived.months_covered).toBe(3.4);
    expect(derived.progress_percent).toBe(56.7);
  });

  it("consolida múltiplas reservas de emergência e caixinhas em summarizeGoals", () => {
    const ef1 = enrichGoal(
      makeGoal({ id: 1, target_months: 6 }),
      600000,
      200000,
    );
    const ef2 = enrichGoal(
      makeGoal({
        id: 2,
        name: "Reserva Liquidez",
        target_mode: "fixed_amount",
        target_amount_cents: 400000,
        target_months: null,
      }),
      200000,
      200000,
    );
    const custom = enrichGoal(
      makeGoal({
        id: 3,
        name: "Notebook",
        kind: "custom",
        target_mode: "fixed_amount",
        target_amount_cents: 500000,
        target_months: null,
      }),
      250000,
      200000,
    );

    const summary = summarizeGoals([ef1, ef2, custom], 200000);
    expect(summary.goals_count).toBe(3);
    expect(summary.emergency_fund_count).toBe(2);
    expect(summary.total_balance_cents).toBe(1050000);
    expect(summary.emergency_fund_balance_cents).toBe(800000);
    expect(summary.emergency_fund_target_cents).toBe(1600000);
    expect(summary.emergency_fund_progress_percent).toBe(50);
    expect(summary.emergency_fund_months_covered).toBe(4);
    expect(summary.total_planned_monthly_contribution_cents).toBe(0);
    expect(summary.emergency_fund_planned_contribution_cents).toBe(0);
    expect(summary.emergency_fund_estimated_months).toBeNull();
  });

  it("calcula projeção de meses até a meta (divisão exata, Math.ceil, atingida, null e custo fixo zero)", () => {
    // Meta R$ 1.200,00, saldo R$ 300,00 -> faltam R$ 900,00
    expect(computeRemainingToTargetCents(30000, 120000)).toBe(90000);
    // Divisão exata: 90000 / 15000 = 6 meses
    expect(computeEstimatedMonthsToTarget(30000, 120000, 15000)).toBe(6);
    // Resto arredondado para cima (Math.ceil): 90001 / 15000 = 6.00006 -> 7 meses
    expect(computeEstimatedMonthsToTarget(29999, 120000, 15000)).toBe(7);
    // Meta já atingida (igual ou acima) -> 0 meses
    expect(computeEstimatedMonthsToTarget(120000, 120000, 15000)).toBe(0);
    expect(computeEstimatedMonthsToTarget(150000, 120000, null)).toBe(0);
    // Sem aporte mensal -> null
    expect(computeEstimatedMonthsToTarget(30000, 120000, null)).toBeNull();
    // Meta efetiva zero (custo fixo zero) -> null e faltante 0
    expect(computeRemainingToTargetCents(30000, 0)).toBe(0);
    expect(computeEstimatedMonthsToTarget(30000, 0, 15000)).toBeNull();

    const ef1 = enrichGoal(
      makeGoal({
        id: 1,
        target_months: 6,
        monthly_contribution_cents: 15000,
      }),
      300000,
      200000, // meta = 1200000, faltam 900000 -> 60 meses
    );
    expect(ef1.remaining_to_target_cents).toBe(900000);
    expect(ef1.estimated_months_to_target).toBe(60);

    const ef2 = enrichGoal(
      makeGoal({
        id: 2,
        name: "Reserva Extra",
        target_mode: "fixed_amount",
        target_amount_cents: 300000,
        target_months: null,
        monthly_contribution_cents: 5000,
      }),
      100000,
      200000,
    );
    const custom = enrichGoal(
      makeGoal({
        id: 3,
        name: "Viagem",
        kind: "custom",
        target_mode: "fixed_amount",
        target_amount_cents: 500000,
        target_months: null,
        monthly_contribution_cents: 25000,
      }),
      0,
      200000,
    );

    // Reserva consolidada: meta = 1500000, saldo = 400000, deficit = 1100000, aporte = 20000 -> 55 meses
    const summary = summarizeGoals([ef1, ef2, custom], 200000);
    expect(summary.total_planned_monthly_contribution_cents).toBe(45000);
    expect(summary.emergency_fund_planned_contribution_cents).toBe(20000);
    expect(summary.emergency_fund_estimated_months).toBe(55);

    const zeroCostSummary = summarizeGoals(
      [
        enrichGoal(
          makeGoal({ id: 1, target_months: 6, monthly_contribution_cents: 15000 }),
          100000,
          0,
        ),
      ],
      0,
    );
    expect(zeroCostSummary.emergency_fund_estimated_months).toBeNull();
  });
});

describe("validações de caixinha e movimentação", () => {
  it("valida criação com valor fixo e em meses decimais", () => {
    const fixedRes = validateCreateGoal({
      name: "  Troca de Notebook ",
      kind: "custom",
      target_mode: "fixed_amount",
      target_amount: "8.500,50",
    });
    expect(fixedRes).toEqual({
      ok: true,
      data: {
        name: "Troca de Notebook",
        kind: "custom",
        target_mode: "fixed_amount",
        target_amount_cents: 850050,
        target_months: null,
        monthly_contribution_cents: null,
      },
    });

    const monthsRes = validateCreateGoal({
      name: "Reserva",
      kind: "emergency_fund",
      target_mode: "months_of_fixed_expenses",
      target_months: "3,5",
      monthly_contribution_cents: 15000,
    });
    expect(monthsRes).toEqual({
      ok: true,
      data: {
        name: "Reserva",
        kind: "emergency_fund",
        target_mode: "months_of_fixed_expenses",
        target_amount_cents: null,
        target_months: 3.5,
        monthly_contribution_cents: 15000,
      },
    });
  });

  it("valida e limpa monthly_contribution_cents e rejeita 0, negativo ou decimal", () => {
    const withBrlString = validateCreateGoal({
      name: "Reserva",
      kind: "emergency_fund",
      target_mode: "fixed_amount",
      target_amount_cents: 100000,
      monthly_contribution: "150,00",
    });
    expect(withBrlString).toEqual({
      ok: true,
      data: {
        name: "Reserva",
        kind: "emergency_fund",
        target_mode: "fixed_amount",
        target_amount_cents: 100000,
        target_months: null,
        monthly_contribution_cents: 15000,
      },
    });

    for (const invalidValue of [0, -100, 150.5, "15000", Number.NaN]) {
      const bad = validateCreateGoal({
        name: "Reserva",
        kind: "emergency_fund",
        target_mode: "fixed_amount",
        target_amount_cents: 100000,
        monthly_contribution_cents: invalidValue,
      });
      expect(bad.ok).toBe(false);
      if (!bad.ok) {
        expect(bad.errors.monthly_contribution_cents).toBeDefined();
      }
    }

    const existing = makeGoal({ monthly_contribution_cents: 15000 });
    const cleared = validatePatchGoal(
      { monthly_contribution_cents: null },
      existing,
    );
    expect(cleared).toEqual({
      ok: true,
      data: {
        target_months: 6,
        target_amount_cents: null,
        monthly_contribution_cents: null,
      },
    });
  });

  it("rejeita payloads inválidos na criação de caixinha", () => {
    const res = validateCreateGoal({
      name: "  ",
      kind: "invalid",
      target_mode: "months_of_fixed_expenses",
      target_months: 0,
    });
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.errors.name).toBeDefined();
      expect(res.errors.kind).toBeDefined();
      expect(res.errors.target_months).toBeDefined();
    }
  });

  it("limpa campo oposto ao alternar target_mode no PATCH", () => {
    const existingMonths = makeGoal({
      target_mode: "months_of_fixed_expenses",
      target_amount_cents: null,
      target_months: 6,
    });

    const missingTarget = validatePatchGoal(
      { target_mode: "fixed_amount" },
      existingMonths,
    );
    expect(missingTarget.ok).toBe(false);

    const switched = validatePatchGoal(
      { target_mode: "fixed_amount", target_amount_cents: 1200000 },
      existingMonths,
    );
    expect(switched).toEqual({
      ok: true,
      data: {
        target_mode: "fixed_amount",
        target_amount_cents: 1200000,
        target_months: null,
      },
    });

    const existingFixed = makeGoal({
      target_mode: "fixed_amount",
      target_amount_cents: 1200000,
      target_months: null,
    });
    const switchedBack = validatePatchGoal(
      { target_mode: "months_of_fixed_expenses", target_months: 4.5 },
      existingFixed,
    );
    expect(switchedBack).toEqual({
      ok: true,
      data: {
        target_mode: "months_of_fixed_expenses",
        target_amount_cents: null,
        target_months: 4.5,
      },
    });
  });

  it("valida criação de movimentações e rejeita data/valor inválidos", () => {
    const okRes = validateCreateGoalTransaction(
      {
        type: "deposit",
        amount: "350,00",
        note: " Aporte mensal ",
      },
      "2026-03-15",
    );
    expect(okRes).toEqual({
      ok: true,
      data: {
        type: "deposit",
        amount_cents: 35000,
        occurred_on: "2026-03-15",
        note: "Aporte mensal",
      },
    });

    const badRes = validateCreateGoalTransaction({
      type: "transfer",
      amount_cents: -100,
      occurred_on: "2026-02-30",
    });
    expect(badRes.ok).toBe(false);
    if (!badRes.ok) {
      expect(badRes.errors.type).toBeDefined();
      expect(badRes.errors.amount_cents).toBeDefined();
      expect(badRes.errors.occurred_on).toBeDefined();
    }
  });
});
