import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";
import {
  computeIncomeSummary,
  getMonthlyNetIncome,
  updateMonthlyNetIncome,
  validateIncomePayload,
} from "@/lib/income";
import { runMigrations } from "@/lib/migrations";

function createTestDb(): DatabaseSync {
  const db = new DatabaseSync(":memory:");
  db.exec("PRAGMA foreign_keys = ON;");
  runMigrations(db);
  return db;
}

describe("validateIncomePayload", () => {
  it("aceita inteiro >= 0 ou null para limpar", () => {
    expect(validateIncomePayload({ monthly_net_income_cents: 550000 })).toEqual({
      ok: true,
      data: { monthly_net_income_cents: 550000 },
    });

    expect(validateIncomePayload({ monthly_net_income_cents: 0 })).toEqual({
      ok: true,
      data: { monthly_net_income_cents: 0 },
    });

    expect(validateIncomePayload({ monthly_net_income_cents: null })).toEqual({
      ok: true,
      data: { monthly_net_income_cents: null },
    });
  });

  it("rejeita payloads inválidos, negativos, decimais, NaN e strings", () => {
    expect(validateIncomePayload(null).ok).toBe(false);
    expect(validateIncomePayload([]).ok).toBe(false);
    expect(validateIncomePayload("5000").ok).toBe(false);
    expect(validateIncomePayload({}).ok).toBe(false);
    expect(validateIncomePayload({ monthly_net_income_cents: -1 }).ok).toBe(
      false,
    );
    expect(validateIncomePayload({ monthly_net_income_cents: 120.5 }).ok).toBe(
      false,
    );
    expect(
      validateIncomePayload({ monthly_net_income_cents: Number.NaN }).ok,
    ).toBe(false);
    expect(
      validateIncomePayload({ monthly_net_income_cents: Infinity }).ok,
    ).toBe(false);
    expect(
      validateIncomePayload({ monthly_net_income_cents: "550000" }).ok,
    ).toBe(false);
  });
});

describe("computeIncomeSummary", () => {
  it("retorna margens nulas quando renda não está configurada", () => {
    expect(
      computeIncomeSummary({
        monthlyNetIncomeCents: null,
        fixedCostsBrlCents: 185200,
      }),
    ).toEqual({
      monthly_net_income_cents: null,
      fixed_costs_brl_cents: 185200,
      remaining_after_fixed_cents: null,
      planned_contributions_cents: 0,
      free_to_spend_cents: null,
    });
  });

  it("calcula margem positiva, zero e negativa preservando o sinal negativo", () => {
    expect(
      computeIncomeSummary({
        monthlyNetIncomeCents: 600000,
        fixedCostsBrlCents: 250000,
        plannedContributionsCents: 100000,
      }),
    ).toEqual({
      monthly_net_income_cents: 600000,
      fixed_costs_brl_cents: 250000,
      remaining_after_fixed_cents: 350000,
      planned_contributions_cents: 100000,
      free_to_spend_cents: 250000,
    });

    expect(
      computeIncomeSummary({
        monthlyNetIncomeCents: 250000,
        fixedCostsBrlCents: 250000,
      }),
    ).toEqual({
      monthly_net_income_cents: 250000,
      fixed_costs_brl_cents: 250000,
      remaining_after_fixed_cents: 0,
      planned_contributions_cents: 0,
      free_to_spend_cents: 0,
    });

    // Sobra positiva após fixos, mas negativa após aportes planejados
    expect(
      computeIncomeSummary({
        monthlyNetIncomeCents: 300000,
        fixedCostsBrlCents: 250000,
        plannedContributionsCents: 100000,
      }),
    ).toEqual({
      monthly_net_income_cents: 300000,
      fixed_costs_brl_cents: 250000,
      remaining_after_fixed_cents: 50000,
      planned_contributions_cents: 100000,
      free_to_spend_cents: -50000,
    });

    // Custos fixos já superam a renda
    expect(
      computeIncomeSummary({
        monthlyNetIncomeCents: 100000,
        fixedCostsBrlCents: 180000,
        plannedContributionsCents: 20000,
      }),
    ).toEqual({
      monthly_net_income_cents: 100000,
      fixed_costs_brl_cents: 180000,
      remaining_after_fixed_cents: -80000,
      planned_contributions_cents: 20000,
      free_to_spend_cents: -100000,
    });
  });
});

describe("SQLite persistence for monthly_net_income_cents", () => {
  it("lê null inicialmente, grava, atualiza para 0 e limpa para null", () => {
    const db = createTestDb();
    try {
      expect(getMonthlyNetIncome(db)).toEqual({
        monthly_net_income_cents: null,
        updated_at: null,
      });

      const saved = updateMonthlyNetIncome(750000, db);
      expect(saved.monthly_net_income_cents).toBe(750000);
      expect(saved.updated_at).toBeTruthy();

      expect(getMonthlyNetIncome(db)).toEqual(saved);

      const zeroed = updateMonthlyNetIncome(0, db);
      expect(zeroed.monthly_net_income_cents).toBe(0);
      expect(getMonthlyNetIncome(db).monthly_net_income_cents).toBe(0);

      const cleared = updateMonthlyNetIncome(null, db);
      expect(cleared).toEqual({
        monthly_net_income_cents: null,
        updated_at: null,
      });
      expect(getMonthlyNetIncome(db)).toEqual({
        monthly_net_income_cents: null,
        updated_at: null,
      });
    } finally {
      db.close();
    }
  });
});
