import { describe, expect, it } from "vitest";
import {
  computeEffectiveTargetCents,
  computeGoalBalanceCents,
  computeMonthsCovered,
  computeProgressPercent,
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
      },
    });

    const monthsRes = validateCreateGoal({
      name: "Reserva",
      kind: "emergency_fund",
      target_mode: "months_of_fixed_expenses",
      target_months: "3,5",
    });
    expect(monthsRes).toEqual({
      ok: true,
      data: {
        name: "Reserva",
        kind: "emergency_fund",
        target_mode: "months_of_fixed_expenses",
        target_amount_cents: null,
        target_months: 3.5,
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
