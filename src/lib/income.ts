import type { DatabaseSync } from "node:sqlite";
import { getDb } from "@/lib/db";
import type { ValidationResult } from "@/lib/expenses";

export const MONTHLY_NET_INCOME_KEY = "monthly_net_income_cents";

export interface IncomePayload {
  monthly_net_income_cents: number | null;
}

export interface IncomeSettingResult {
  monthly_net_income_cents: number | null;
  updated_at: string | null;
}

export interface IncomeSummary {
  monthly_net_income_cents: number | null;
  fixed_costs_brl_cents: number;
  remaining_after_fixed_cents: number | null;
  planned_contributions_cents: number;
  free_to_spend_cents: number | null;
}

export interface ComputeIncomeSummaryInput {
  monthlyNetIncomeCents: number | null;
  fixedCostsBrlCents: number;
  plannedContributionsCents?: number;
}

/**
 * Validates the `PUT /api/settings/income` JSON payload:
 * accepts `{ monthly_net_income_cents: integer >= 0 | null }`.
 */
export function validateIncomePayload(
  input: unknown,
): ValidationResult<IncomePayload> {
  if (typeof input !== "object" || input === null || Array.isArray(input)) {
    return {
      ok: false,
      errors: { body: "Payload JSON deve ser um objeto." },
    };
  }

  const record = input as Record<string, unknown>;
  const raw = record.monthly_net_income_cents;

  if (raw === null) {
    return {
      ok: true,
      data: { monthly_net_income_cents: null },
    };
  }

  if (typeof raw !== "number" || !Number.isSafeInteger(raw) || raw < 0) {
    return {
      ok: false,
      errors: {
        monthly_net_income_cents:
          "monthly_net_income_cents deve ser um número inteiro em centavos maior ou igual a zero, ou null para limpar.",
      },
    };
  }

  return {
    ok: true,
    data: { monthly_net_income_cents: raw === 0 ? 0 : raw },
  };
}

/**
 * Computes net income margins after fixed costs and planned goal contributions.
 * Negative margins are preserved without clamping.
 */
export function computeIncomeSummary({
  monthlyNetIncomeCents,
  fixedCostsBrlCents,
  plannedContributionsCents = 0,
}: ComputeIncomeSummaryInput): IncomeSummary {
  if (
    monthlyNetIncomeCents !== null &&
    (!Number.isSafeInteger(monthlyNetIncomeCents) || monthlyNetIncomeCents < 0)
  ) {
    throw new Error(
      "monthlyNetIncomeCents deve ser null ou um inteiro não negativo em centavos.",
    );
  }

  if (!Number.isSafeInteger(fixedCostsBrlCents) || fixedCostsBrlCents < 0) {
    throw new Error(
      "fixedCostsBrlCents deve ser um inteiro não negativo em centavos.",
    );
  }

  if (
    !Number.isSafeInteger(plannedContributionsCents) ||
    plannedContributionsCents < 0
  ) {
    throw new Error(
      "plannedContributionsCents deve ser um inteiro não negativo em centavos.",
    );
  }

  if (monthlyNetIncomeCents === null) {
    return {
      monthly_net_income_cents: null,
      fixed_costs_brl_cents: fixedCostsBrlCents,
      remaining_after_fixed_cents: null,
      planned_contributions_cents: plannedContributionsCents,
      free_to_spend_cents: null,
    };
  }

  const remainingAfterFixed = monthlyNetIncomeCents - fixedCostsBrlCents;
  const freeToSpend = remainingAfterFixed - plannedContributionsCents;

  return {
    monthly_net_income_cents: monthlyNetIncomeCents,
    fixed_costs_brl_cents: fixedCostsBrlCents,
    remaining_after_fixed_cents: remainingAfterFixed,
    planned_contributions_cents: plannedContributionsCents,
    free_to_spend_cents: freeToSpend,
  };
}

export function getMonthlyNetIncome(
  db: DatabaseSync = getDb(),
): IncomeSettingResult {
  const row = db
    .prepare("SELECT value, updated_at FROM settings WHERE key = ?")
    .get(MONTHLY_NET_INCOME_KEY) as
    | { value: string; updated_at: string }
    | undefined;

  if (!row) {
    return {
      monthly_net_income_cents: null,
      updated_at: null,
    };
  }

  if (!/^\d+$/.test(row.value)) {
    return {
      monthly_net_income_cents: null,
      updated_at: row.updated_at,
    };
  }

  const parsed = Number(row.value);
  if (!Number.isSafeInteger(parsed) || parsed < 0) {
    return {
      monthly_net_income_cents: null,
      updated_at: row.updated_at,
    };
  }

  return {
    monthly_net_income_cents: parsed,
    updated_at: row.updated_at,
  };
}

export function updateMonthlyNetIncome(
  monthlyNetIncomeCents: number | null,
  db: DatabaseSync = getDb(),
): IncomeSettingResult {
  if (monthlyNetIncomeCents === null) {
    db.prepare("DELETE FROM settings WHERE key = ?").run(
      MONTHLY_NET_INCOME_KEY,
    );
    return {
      monthly_net_income_cents: null,
      updated_at: null,
    };
  }

  if (!Number.isSafeInteger(monthlyNetIncomeCents) || monthlyNetIncomeCents < 0) {
    throw new Error(
      "monthlyNetIncomeCents deve ser null ou um inteiro não negativo em centavos.",
    );
  }

  const now = new Date().toISOString();
  db.prepare(
    `
      INSERT INTO settings (key, value, updated_at)
      VALUES (?, ?, ?)
      ON CONFLICT(key) DO UPDATE SET
        value = excluded.value,
        updated_at = excluded.updated_at
    `,
  ).run(MONTHLY_NET_INCOME_KEY, String(monthlyNetIncomeCents), now);

  return {
    monthly_net_income_cents: monthlyNetIncomeCents,
    updated_at: now,
  };
}
