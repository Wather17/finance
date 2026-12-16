import { describe, expect, it } from "vitest";
import {
  convertToBrlCents,
  formatCentsAsInput,
  formatCurrencyCents,
  getMonthlyEquivalentCents,
  getNextDueDate,
  parseAmountToCents,
  summarizeFixedExpenses,
  validateCreateFixedExpense,
  validatePatchFixedExpense,
  type ExchangeRates,
  type FixedExpenseRecord,
} from "@/lib/expenses";

function makeExpense(
  overrides: Partial<FixedExpenseRecord> = {},
): FixedExpenseRecord {
  return {
    id: 1,
    name: "Teste",
    amount_cents: 10000,
    currency: "BRL",
    billing_cycle: "monthly",
    due_day: 10,
    next_due_date: null,
    status: "active",
    notes: "",
    created_at: "2026-01-01T00:00:00.000Z",
    updated_at: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

describe("getMonthlyEquivalentCents", () => {
  it("aplica exatamente as fórmulas de equivalência mensal para todos os ciclos", () => {
    expect(getMonthlyEquivalentCents(12000, "monthly")).toBe(12000);
    expect(getMonthlyEquivalentCents(12000, "annual")).toBe(1000);
    expect(getMonthlyEquivalentCents(1000, "annual")).toBe(83);
    expect(getMonthlyEquivalentCents(1000, "quarterly")).toBe(333);
    expect(getMonthlyEquivalentCents(1000, "weekly")).toBe(4333);
    expect(getMonthlyEquivalentCents(0, "monthly")).toBe(0);
  });

  it("rejeita valores negativos ou não finitos", () => {
    expect(() => getMonthlyEquivalentCents(-100, "monthly")).toThrow();
    expect(() => getMonthlyEquivalentCents(Number.NaN, "monthly")).toThrow();
  });
});

describe("convertToBrlCents", () => {
  const rates: ExchangeRates = { USD: 5.8, EUR: 6.2 };

  it("converte BRL, USD e EUR arredondando para centavos inteiros", () => {
    expect(convertToBrlCents(5000, "BRL", rates)).toBe(5000);
    expect(convertToBrlCents(2000, "USD", rates)).toBe(11600);
    expect(convertToBrlCents(1000, "EUR", rates)).toBe(6200);
    expect(convertToBrlCents(199, "USD", { USD: 5.55, EUR: 6.0 })).toBe(1104);
  });
});

describe("getNextDueDate", () => {
  it("calcula vencimento mensal no mesmo mês ou no mês seguinte", () => {
    const expense = makeExpense({ billing_cycle: "monthly", due_day: 15 });

    expect(getNextDueDate(expense, "2026-03-10")).toBe("2026-03-15");
    expect(getNextDueDate(expense, "2026-03-15")).toBe("2026-03-15");
    expect(getNextDueDate(expense, "2026-03-16")).toBe("2026-04-15");
    expect(getNextDueDate(expense, "2026-12-20")).toBe("2027-01-15");
  });

  it("ajusta dia 31 em meses mais curtos e considera ano bissexto", () => {
    const expense = makeExpense({ billing_cycle: "monthly", due_day: 31 });

    expect(getNextDueDate(expense, "2026-02-01")).toBe("2026-02-28");
    expect(getNextDueDate(expense, "2026-02-28")).toBe("2026-02-28");
    expect(getNextDueDate(expense, "2024-02-01")).toBe("2024-02-29");
    expect(getNextDueDate(expense, "2024-02-29")).toBe("2024-02-29");
    expect(getNextDueDate(expense, "2026-04-10")).toBe("2026-04-30");
  });

  it("calcula recorrência semanal avançando de 7 em 7 dias sem deslocamento de fuso", () => {
    const expense = makeExpense({
      billing_cycle: "weekly",
      due_day: null,
      next_due_date: "2026-02-01",
    });

    expect(getNextDueDate(expense, "2026-01-25")).toBe("2026-02-01");
    expect(getNextDueDate(expense, "2026-02-01")).toBe("2026-02-01");
    expect(getNextDueDate(expense, "2026-02-02")).toBe("2026-02-08");
    expect(getNextDueDate(expense, "2026-02-10")).toBe("2026-02-15");
  });

  it("calcula recorrência trimestral e anual preservando o dia âncora", () => {
    const quarterly = makeExpense({
      billing_cycle: "quarterly",
      due_day: null,
      next_due_date: "2025-11-30",
    });
    expect(getNextDueDate(quarterly, "2026-02-01")).toBe("2026-02-28");
    expect(getNextDueDate(quarterly, "2026-03-01")).toBe("2026-05-30");

    const annualLeap = makeExpense({
      billing_cycle: "annual",
      due_day: null,
      next_due_date: "2024-02-29",
    });
    expect(getNextDueDate(annualLeap, "2025-02-01")).toBe("2025-02-28");
    expect(getNextDueDate(annualLeap, "2025-03-01")).toBe("2026-02-28");
    expect(getNextDueDate(annualLeap, "2028-02-01")).toBe("2028-02-29");
  });
});

describe("summarizeFixedExpenses", () => {
  it("consolida apenas itens ativos por moeda e em BRL (mensal e anual)", () => {
    const rates: ExchangeRates = { USD: 5.5, EUR: 6.0 };
    const expenses: FixedExpenseRecord[] = [
      makeExpense({
        id: 1,
        name: "Aluguel",
        amount_cents: 250000,
        currency: "BRL",
        billing_cycle: "monthly",
        status: "active",
      }),
      makeExpense({
        id: 2,
        name: "Cloud",
        amount_cents: 2000,
        currency: "USD",
        billing_cycle: "monthly",
        status: "active",
      }),
      makeExpense({
        id: 3,
        name: "Software Anual EUR",
        amount_cents: 12000,
        currency: "EUR",
        billing_cycle: "annual",
        due_day: null,
        next_due_date: "2026-06-01",
        status: "active",
      }),
      makeExpense({
        id: 4,
        name: "Streaming Pausado",
        amount_cents: 5000,
        currency: "BRL",
        billing_cycle: "monthly",
        status: "paused",
      }),
    ];

    const summary = summarizeFixedExpenses(expenses, rates);

    // BRL: 250000 + USD: 2000 * 5.5 = 11000 + EUR: (12000/12=1000) * 6.0 = 6000
    expect(summary.active_count).toBe(3);
    expect(summary.paused_count).toBe(1);
    expect(summary.total_monthly_brl_cents).toBe(267000);
    expect(summary.total_annual_brl_cents).toBe(267000 * 12);
    expect(summary.subtotals_by_currency.BRL).toEqual({
      currency: "BRL",
      active_count: 1,
      monthly_original_cents: 250000,
      monthly_brl_cents: 250000,
    });
    expect(summary.subtotals_by_currency.USD).toEqual({
      currency: "USD",
      active_count: 1,
      monthly_original_cents: 2000,
      monthly_brl_cents: 11000,
    });
    expect(summary.subtotals_by_currency.EUR).toEqual({
      currency: "EUR",
      active_count: 1,
      monthly_original_cents: 1000,
      monthly_brl_cents: 6000,
    });
  });
});

describe("parseAmountToCents e validações", () => {
  it("converte strings PT-BR e EN para centavos e rejeita entradas inválidas", () => {
    expect(parseAmountToCents("49,90")).toBe(4990);
    expect(parseAmountToCents("49.90")).toBe(4990);
    expect(parseAmountToCents("1.234,56")).toBe(123456);
    expect(parseAmountToCents("1,234.56")).toBe(123456);
    expect(parseAmountToCents(19.99)).toBe(1999);
    expect(parseAmountToCents("0")).toBeNull();
    expect(parseAmountToCents("-10")).toBeNull();
    expect(parseAmountToCents("abc")).toBeNull();
  });

  it("valida criação e atualização parcial respeitando ciclo mensal vs não mensal", () => {
    const missingDueDay = validateCreateFixedExpense({
      name: "Internet",
      amount_cents: 12000,
      currency: "BRL",
      billing_cycle: "monthly",
    });
    expect(missingDueDay.ok).toBe(false);

    const validAnnual = validateCreateFixedExpense({
      name: "Domínio",
      amount: 120,
      currency: "USD",
      billing_cycle: "annual",
      next_due_date: "2026-08-15",
    });
    expect(validAnnual.ok).toBe(true);
    if (validAnnual.ok) {
      expect(validAnnual.data.amount_cents).toBe(12000);
      expect(validAnnual.data.status).toBe("active");
    }

    const existingNonMonthly = makeExpense({
      billing_cycle: "annual",
      due_day: null,
      next_due_date: "2026-08-15",
    });
    const invalidCycleSwitch = validatePatchFixedExpense(
      { billing_cycle: "monthly" },
      existingNonMonthly,
    );
    expect(invalidCycleSwitch.ok).toBe(false);

    const validCycleSwitch = validatePatchFixedExpense(
      { billing_cycle: "monthly", due_day: 20 },
      existingNonMonthly,
    );
    expect(validCycleSwitch.ok).toBe(true);
  });

  it("formata valores em moeda/input e rejeita payloads inválidos em criação e patch", () => {
    expect(formatCurrencyCents(12345, "BRL")).toContain("123,45");
    expect(formatCentsAsInput(12345)).toBe("123,45");
    expect(parseAmountToCents("1.234.567")).toBe(123456700);
    expect(parseAmountToCents("1.23.45")).toBeNull();
    expect(parseAmountToCents("1,2,3")).toBeNull();

    expect(validateCreateFixedExpense(null).ok).toBe(false);
    expect(
      validateCreateFixedExpense({
        name: "a".repeat(121),
        amount: "abc",
        currency: "BRL",
        billing_cycle: "weekly",
        due_day: 32,
        next_due_date: "2026-02-31",
        status: "unknown",
        notes: 123,
      }).ok,
    ).toBe(false);

    expect(
      validateCreateFixedExpense({
        name: "Domínio",
        currency: "BRL",
        billing_cycle: "annual",
        notes: "x".repeat(501),
      }).ok,
    ).toBe(false);

    const createdPaused = validateCreateFixedExpense({
      name: "Seguro",
      amount_cents: 50000,
      currency: "BRL",
      billing_cycle: "annual",
      next_due_date: "2026-10-10",
      status: "paused",
      notes: "Anual",
    });
    expect(createdPaused.ok).toBe(true);

    const existing = makeExpense();
    expect(validatePatchFixedExpense(null, existing).ok).toBe(false);
    expect(validatePatchFixedExpense({}, existing).ok).toBe(false);

    const invalidPatchFields = validatePatchFixedExpense(
      {
        name: "",
        currency: "GBP",
        billing_cycle: "daily",
        status: "deleted",
        notes: 99,
      },
      existing,
    );
    expect(invalidPatchFields.ok).toBe(false);

    const validPatchFields = validatePatchFixedExpense(
      {
        name: "Internet Atualizada",
        currency: "USD",
        next_due_date: "2026-05-01",
        notes: null,
      },
      existing,
    );
    expect(validPatchFields.ok).toBe(true);
    if (validPatchFields.ok) {
      expect(validPatchFields.data.name).toBe("Internet Atualizada");
      expect(validPatchFields.data.currency).toBe("USD");
      expect(validPatchFields.data.notes).toBe("");
    }
  });
});
