import type { DatabaseSync } from "node:sqlite";
import { getDb } from "@/lib/db";
import { getFixedExpensesOverview } from "@/lib/expenses-repository";
import {
  enrichGoal,
  summarizeGoals,
  type CreateGoalInput,
  type CreateGoalTransactionInput,
  type GoalRecord,
  type GoalsSummary,
  type GoalTransactionRecord,
  type GoalWithDerived,
  type UpdateGoalInput,
} from "@/lib/goals";

export interface GoalsOverview {
  items: GoalWithDerived[];
  summary: GoalsSummary;
  monthly_fixed_total_brl_cents: number;
}

export type CreateGoalTransactionResult =
  | { ok: true; transaction: GoalTransactionRecord }
  | { ok: false; reason: "goal_not_found" }
  | {
      ok: false;
      reason: "insufficient_balance";
      current_balance_cents: number;
    };

export type DeleteGoalTransactionResult =
  | { ok: true; deleted_id: number }
  | { ok: false; reason: "goal_not_found" | "tx_not_found" }
  | {
      ok: false;
      reason: "negative_balance_after_delete";
      current_balance_cents: number;
    };

const GOAL_COLUMNS = `
  id,
  name,
  kind,
  target_mode,
  target_amount_cents,
  target_months,
  monthly_contribution_cents,
  created_at,
  updated_at
`;

const TX_COLUMNS = `
  id,
  goal_id,
  type,
  amount_cents,
  occurred_on,
  note,
  created_at
`;

function withImmediateTransaction<T>(db: DatabaseSync, fn: () => T): T {
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = fn();
    if (db.isTransaction) {
      db.exec("COMMIT");
    }
    return result;
  } catch (error) {
    if (db.isTransaction) {
      db.exec("ROLLBACK");
    }
    throw error;
  }
}

export function listGoals(db: DatabaseSync = getDb()): GoalRecord[] {
  return db
    .prepare(
      `SELECT ${GOAL_COLUMNS}
       FROM goals
       ORDER BY CASE WHEN kind = 'emergency_fund' THEN 0 ELSE 1 END ASC, id DESC`,
    )
    .all() as unknown as GoalRecord[];
}

export function getGoalById(
  id: number,
  db: DatabaseSync = getDb(),
): GoalRecord | null {
  const row = db
    .prepare(`SELECT ${GOAL_COLUMNS} FROM goals WHERE id = ?`)
    .get(id) as unknown as GoalRecord | undefined;
  return row ?? null;
}

export function getGoalBalanceCents(
  goalId: number,
  db: DatabaseSync = getDb(),
): number {
  const row = db
    .prepare(
      `SELECT
         COALESCE(SUM(CASE WHEN type = 'deposit' THEN amount_cents ELSE 0 END), 0)
         - COALESCE(SUM(CASE WHEN type = 'withdraw' THEN amount_cents ELSE 0 END), 0)
         AS balance_cents
       FROM goal_transactions
       WHERE goal_id = ?`,
    )
    .get(goalId) as { balance_cents: number } | undefined;
  return row?.balance_cents ?? 0;
}

export function getGoalBalancesMap(
  db: DatabaseSync = getDb(),
): Map<number, number> {
  const rows = db
    .prepare(
      `SELECT
         goal_id,
         COALESCE(SUM(CASE WHEN type = 'deposit' THEN amount_cents ELSE 0 END), 0)
         - COALESCE(SUM(CASE WHEN type = 'withdraw' THEN amount_cents ELSE 0 END), 0)
         AS balance_cents
       FROM goal_transactions
       GROUP BY goal_id`,
    )
    .all() as Array<{ goal_id: number; balance_cents: number }>;

  const map = new Map<number, number>();
  for (const row of rows) {
    map.set(row.goal_id, row.balance_cents);
  }
  return map;
}

export function getEnrichedGoalById(
  id: number,
  db: DatabaseSync = getDb(),
): GoalWithDerived | null {
  const goal = getGoalById(id, db);
  if (!goal) {
    return null;
  }
  const balance = getGoalBalanceCents(id, db);
  const monthlyFixed = getFixedExpensesOverview(db).summary.total_monthly_brl_cents;
  return enrichGoal(goal, balance, monthlyFixed);
}

export function getGoalsOverview(db: DatabaseSync = getDb()): GoalsOverview {
  const goals = listGoals(db);
  const balances = getGoalBalancesMap(db);
  const monthlyFixedTotalBrlCents =
    getFixedExpensesOverview(db).summary.total_monthly_brl_cents;

  const items = goals.map((goal) =>
    enrichGoal(goal, balances.get(goal.id) ?? 0, monthlyFixedTotalBrlCents),
  );
  const summary = summarizeGoals(items, monthlyFixedTotalBrlCents);

  return {
    items,
    summary,
    monthly_fixed_total_brl_cents: monthlyFixedTotalBrlCents,
  };
}

export function createGoal(
  input: CreateGoalInput,
  db: DatabaseSync = getDb(),
): GoalRecord {
  const now = new Date().toISOString();
  const targetAmountCents =
    input.target_mode === "fixed_amount" ? input.target_amount_cents : null;
  const targetMonths =
    input.target_mode === "months_of_fixed_expenses"
      ? input.target_months
      : null;

  const result = db
    .prepare(
      `INSERT INTO goals (
        name,
        kind,
        target_mode,
        target_amount_cents,
        target_months,
        monthly_contribution_cents,
        created_at,
        updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      input.name,
      input.kind,
      input.target_mode,
      targetAmountCents,
      targetMonths,
      input.monthly_contribution_cents ?? null,
      now,
      now,
    );

  const created = getGoalById(Number(result.lastInsertRowid), db);
  if (!created) {
    throw new Error("Falha ao recuperar caixinha recém-criada.");
  }
  return created;
}

export function updateGoal(
  id: number,
  patch: UpdateGoalInput,
  db: DatabaseSync = getDb(),
): GoalRecord | null {
  const existing = getGoalById(id, db);
  if (!existing) {
    return null;
  }

  const nextName = patch.name ?? existing.name;
  const nextKind = patch.kind ?? existing.kind;
  const nextMode = patch.target_mode ?? existing.target_mode;
  const nextTargetAmountCents =
    nextMode === "fixed_amount"
      ? (patch.target_amount_cents ?? existing.target_amount_cents)
      : null;
  const nextTargetMonths =
    nextMode === "months_of_fixed_expenses"
      ? (patch.target_months ?? existing.target_months)
      : null;
  const nextMonthlyContributionCents =
    patch.monthly_contribution_cents !== undefined
      ? patch.monthly_contribution_cents
      : existing.monthly_contribution_cents;
  const now = new Date().toISOString();

  db.prepare(
    `UPDATE goals
     SET name = ?,
         kind = ?,
         target_mode = ?,
         target_amount_cents = ?,
         target_months = ?,
         monthly_contribution_cents = ?,
         updated_at = ?
     WHERE id = ?`,
  ).run(
    nextName,
    nextKind,
    nextMode,
    nextTargetAmountCents,
    nextTargetMonths,
    nextMonthlyContributionCents,
    now,
    id,
  );

  return getGoalById(id, db);
}

export function deleteGoal(id: number, db: DatabaseSync = getDb()): boolean {
  const result = db.prepare("DELETE FROM goals WHERE id = ?").run(id);
  return Number(result.changes) > 0;
}

export function listGoalTransactions(
  goalId: number,
  db: DatabaseSync = getDb(),
): GoalTransactionRecord[] {
  return db
    .prepare(
      `SELECT ${TX_COLUMNS}
       FROM goal_transactions
       WHERE goal_id = ?
       ORDER BY occurred_on DESC, created_at DESC, id DESC`,
    )
    .all(goalId) as unknown as GoalTransactionRecord[];
}

export function getGoalTransactionById(
  goalId: number,
  txId: number,
  db: DatabaseSync = getDb(),
): GoalTransactionRecord | null {
  const row = db
    .prepare(
      `SELECT ${TX_COLUMNS}
       FROM goal_transactions
       WHERE id = ? AND goal_id = ?`,
    )
    .get(txId, goalId) as unknown as GoalTransactionRecord | undefined;
  return row ?? null;
}

export function createGoalTransaction(
  goalId: number,
  input: CreateGoalTransactionInput,
  db: DatabaseSync = getDb(),
): CreateGoalTransactionResult {
  return withImmediateTransaction(db, () => {
    const goal = getGoalById(goalId, db);
    if (!goal) {
      db.exec("ROLLBACK");
      return { ok: false, reason: "goal_not_found" };
    }

    if (input.type === "withdraw") {
      const currentBalance = getGoalBalanceCents(goalId, db);
      if (input.amount_cents > currentBalance) {
        db.exec("ROLLBACK");
        return {
          ok: false,
          reason: "insufficient_balance",
          current_balance_cents: currentBalance,
        };
      }
    }

    const now = new Date().toISOString();
    const result = db
      .prepare(
        `INSERT INTO goal_transactions (
          goal_id,
          type,
          amount_cents,
          occurred_on,
          note,
          created_at
        ) VALUES (?, ?, ?, ?, ?, ?)`,
      )
      .run(
        goalId,
        input.type,
        input.amount_cents,
        input.occurred_on,
        input.note,
        now,
      );

    const created = getGoalTransactionById(
      goalId,
      Number(result.lastInsertRowid),
      db,
    );
    if (!created) {
      throw new Error("Falha ao recuperar movimentação recém-criada.");
    }

    return { ok: true, transaction: created };
  });
}

export function deleteGoalTransaction(
  goalId: number,
  txId: number,
  db: DatabaseSync = getDb(),
): DeleteGoalTransactionResult {
  return withImmediateTransaction(db, () => {
    const goal = getGoalById(goalId, db);
    if (!goal) {
      db.exec("ROLLBACK");
      return { ok: false, reason: "goal_not_found" };
    }

    const tx = getGoalTransactionById(goalId, txId, db);
    if (!tx) {
      db.exec("ROLLBACK");
      return { ok: false, reason: "tx_not_found" };
    }

    if (tx.type === "deposit") {
      const currentBalance = getGoalBalanceCents(goalId, db);
      if (currentBalance - tx.amount_cents < 0) {
        db.exec("ROLLBACK");
        return {
          ok: false,
          reason: "negative_balance_after_delete",
          current_balance_cents: currentBalance,
        };
      }
    }

    db.prepare("DELETE FROM goal_transactions WHERE id = ? AND goal_id = ?").run(
      txId,
      goalId,
    );

    return { ok: true, deleted_id: txId };
  });
}
