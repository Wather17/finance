import type { DatabaseSync } from "node:sqlite";
import { getDb } from "@/lib/db";
import {
  DEFAULT_EXCHANGE_RATES,
  type ExchangeRates,
  type ValidationResult,
} from "@/lib/expenses";

export const EXCHANGE_RATE_KEYS = {
  USD: "exchange_rate_USD",
  EUR: "exchange_rate_EUR",
} as const;

export interface ExchangeRatesResult extends ExchangeRates {
  updated_at: string | null;
}

function parseStoredRate(raw: string | undefined, fallback: number): number {
  if (!raw) {
    return fallback;
  }
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function validateRateNumber(
  value: unknown,
  label: string,
): { ok: true; value: number } | { ok: false; message: string } {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) {
    return {
      ok: false,
      message: `${label} deve ser um número positivo maior que zero.`,
    };
  }
  return { ok: true, value };
}

export function validateExchangeRatesPayload(
  input: unknown,
): ValidationResult<ExchangeRates> {
  if (typeof input !== "object" || input === null || Array.isArray(input)) {
    return {
      ok: false,
      errors: { body: "Payload JSON deve ser um objeto." },
    };
  }

  const record = input as Record<string, unknown>;
  const errors: Record<string, string> = {};

  const usdCheck = validateRateNumber(record.USD, "Taxa USD");
  if (!usdCheck.ok) {
    errors.USD = usdCheck.message;
  }

  const eurCheck = validateRateNumber(record.EUR, "Taxa EUR");
  if (!eurCheck.ok) {
    errors.EUR = eurCheck.message;
  }

  if (Object.keys(errors).length > 0 || !usdCheck.ok || !eurCheck.ok) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    data: {
      USD: usdCheck.value,
      EUR: eurCheck.value,
    },
  };
}

export function getExchangeRates(db: DatabaseSync = getDb()): ExchangeRatesResult {
  const rows = db
    .prepare(
      "SELECT key, value, updated_at FROM settings WHERE key IN (?, ?)",
    )
    .all(EXCHANGE_RATE_KEYS.USD, EXCHANGE_RATE_KEYS.EUR) as Array<{
    key: string;
    value: string;
    updated_at: string;
  }>;

  const byKey = new Map(rows.map((row) => [row.key, row]));
  const usdRow = byKey.get(EXCHANGE_RATE_KEYS.USD);
  const eurRow = byKey.get(EXCHANGE_RATE_KEYS.EUR);

  let latestUpdatedAt: string | null = null;
  for (const row of rows) {
    if (!latestUpdatedAt || row.updated_at > latestUpdatedAt) {
      latestUpdatedAt = row.updated_at;
    }
  }

  return {
    USD: parseStoredRate(usdRow?.value, DEFAULT_EXCHANGE_RATES.USD),
    EUR: parseStoredRate(eurRow?.value, DEFAULT_EXCHANGE_RATES.EUR),
    updated_at: latestUpdatedAt,
  };
}

export function updateExchangeRates(
  rates: ExchangeRates,
  db: DatabaseSync = getDb(),
): ExchangeRatesResult {
  const now = new Date().toISOString();
  const upsert = db.prepare(`
    INSERT INTO settings (key, value, updated_at)
    VALUES (?, ?, ?)
    ON CONFLICT(key) DO UPDATE SET
      value = excluded.value,
      updated_at = excluded.updated_at
  `);

  db.exec("BEGIN");
  try {
    upsert.run(EXCHANGE_RATE_KEYS.USD, String(rates.USD), now);
    upsert.run(EXCHANGE_RATE_KEYS.EUR, String(rates.EUR), now);
    db.exec("COMMIT");
  } catch (error) {
    if (db.isTransaction) {
      db.exec("ROLLBACK");
    }
    throw error;
  }

  return {
    USD: rates.USD,
    EUR: rates.EUR,
    updated_at: now,
  };
}
