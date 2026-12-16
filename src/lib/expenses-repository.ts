import type { DatabaseSync } from "node:sqlite";
import { getDb } from "@/lib/db";
import {
  getExchangeRates,
  type ExchangeRatesResult,
} from "@/lib/exchange-rates";
import {
  enrichFixedExpense,
  getTodayCivilDate,
  summarizeFixedExpenses,
  type CreateFixedExpenseInput,
  type FixedExpenseRecord,
  type FixedExpensesSummary,
  type FixedExpenseWithDerived,
  type UpdateFixedExpenseInput,
} from "@/lib/expenses";

export interface FixedExpensesOverview {
  items: FixedExpenseWithDerived[];
  summary: FixedExpensesSummary;
  exchange_rates: ExchangeRatesResult;
}

const SELECT_COLUMNS = `
  id,
  name,
  amount_cents,
  currency,
  billing_cycle,
  due_day,
  next_due_date,
  status,
  notes,
  created_at,
  updated_at
`;

export function listFixedExpenses(
  db: DatabaseSync = getDb(),
): FixedExpenseRecord[] {
  return db
    .prepare(
      `SELECT ${SELECT_COLUMNS}
       FROM fixed_expenses
       ORDER BY CASE WHEN status = 'active' THEN 0 ELSE 1 END ASC, id DESC`,
    )
    .all() as unknown as FixedExpenseRecord[];
}

export function getFixedExpenseById(
  id: number,
  db: DatabaseSync = getDb(),
): FixedExpenseRecord | null {
  const row = db
    .prepare(`SELECT ${SELECT_COLUMNS} FROM fixed_expenses WHERE id = ?`)
    .get(id) as unknown as FixedExpenseRecord | undefined;
  return row ?? null;
}

export function createFixedExpense(
  input: CreateFixedExpenseInput,
  db: DatabaseSync = getDb(),
): FixedExpenseRecord {
  const now = new Date().toISOString();
  const result = db
    .prepare(
      `INSERT INTO fixed_expenses (
        name,
        amount_cents,
        currency,
        billing_cycle,
        due_day,
        next_due_date,
        status,
        notes,
        created_at,
        updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      input.name,
      input.amount_cents,
      input.currency,
      input.billing_cycle,
      input.due_day,
      input.next_due_date,
      input.status,
      input.notes,
      now,
      now,
    );

  const created = getFixedExpenseById(Number(result.lastInsertRowid), db);
  if (!created) {
    throw new Error("Falha ao recuperar despesa fixa recém-criada.");
  }
  return created;
}

export function updateFixedExpense(
  id: number,
  patch: UpdateFixedExpenseInput,
  db: DatabaseSync = getDb(),
): FixedExpenseRecord | null {
  const existing = getFixedExpenseById(id, db);
  if (!existing) {
    return null;
  }

  const nextName = patch.name ?? existing.name;
  const nextAmountCents = patch.amount_cents ?? existing.amount_cents;
  const nextCurrency = patch.currency ?? existing.currency;
  const nextCycle = patch.billing_cycle ?? existing.billing_cycle;
  const nextDueDay =
    patch.due_day !== undefined ? patch.due_day : existing.due_day;
  const nextDueDate =
    patch.next_due_date !== undefined
      ? patch.next_due_date
      : existing.next_due_date;
  const nextStatus = patch.status ?? existing.status;
  const nextNotes = patch.notes !== undefined ? patch.notes : existing.notes;
  const now = new Date().toISOString();

  db.prepare(
    `UPDATE fixed_expenses
     SET name = ?,
         amount_cents = ?,
         currency = ?,
         billing_cycle = ?,
         due_day = ?,
         next_due_date = ?,
         status = ?,
         notes = ?,
         updated_at = ?
     WHERE id = ?`,
  ).run(
    nextName,
    nextAmountCents,
    nextCurrency,
    nextCycle,
    nextDueDay,
    nextDueDate,
    nextStatus,
    nextNotes,
    now,
    id,
  );

  return getFixedExpenseById(id, db);
}

export function deleteFixedExpense(
  id: number,
  db: DatabaseSync = getDb(),
): boolean {
  const result = db.prepare("DELETE FROM fixed_expenses WHERE id = ?").run(id);
  return Number(result.changes) > 0;
}

export function getFixedExpensesOverview(
  db: DatabaseSync = getDb(),
  referenceDate: string | Date = getTodayCivilDate(),
): FixedExpensesOverview {
  const expenses = listFixedExpenses(db);
  const exchangeRates = getExchangeRates(db);
  const items = expenses.map((expense) =>
    enrichFixedExpense(expense, exchangeRates, referenceDate),
  );
  const summary = summarizeFixedExpenses(expenses, exchangeRates);

  return {
    items,
    summary,
    exchange_rates: exchangeRates,
  };
}
