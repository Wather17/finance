import type { DatabaseSync } from "node:sqlite";

export interface Migration {
  version: number;
  name: string;
  up: (db: DatabaseSync) => void;
}

export const MIGRATIONS: Migration[] = [
  {
    version: 1,
    name: "create_settings",
    up: (db) => {
      db.exec(`
        CREATE TABLE IF NOT EXISTS settings (
          key TEXT PRIMARY KEY,
          value TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );
      `);
    },
  },
  {
    version: 2,
    name: "create_fixed_expenses_and_exchange_rates",
    up: (db) => {
      db.exec(`
        CREATE TABLE IF NOT EXISTS fixed_expenses (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          name TEXT NOT NULL,
          amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
          currency TEXT NOT NULL CHECK (currency IN ('BRL', 'USD', 'EUR')),
          billing_cycle TEXT NOT NULL CHECK (billing_cycle IN ('weekly', 'monthly', 'quarterly', 'annual')),
          due_day INTEGER CHECK (due_day IS NULL OR (due_day >= 1 AND due_day <= 31)),
          next_due_date TEXT,
          status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused')),
          notes TEXT NOT NULL DEFAULT '',
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );

        CREATE INDEX IF NOT EXISTS idx_fixed_expenses_status
          ON fixed_expenses (status);
      `);

      const now = new Date().toISOString();
      const seedSetting = db.prepare(
        "INSERT OR IGNORE INTO settings (key, value, updated_at) VALUES (?, ?, ?)",
      );
      seedSetting.run("exchange_rate_USD", "5.80", now);
      seedSetting.run("exchange_rate_EUR", "6.20", now);
    },
  },
  {
    version: 3,
    name: "create_goals_and_goal_transactions",
    up: (db) => {
      db.exec(`
        CREATE TABLE IF NOT EXISTS goals (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          name TEXT NOT NULL,
          kind TEXT NOT NULL CHECK (kind IN ('emergency_fund', 'custom')),
          target_mode TEXT NOT NULL CHECK (target_mode IN ('fixed_amount', 'months_of_fixed_expenses')),
          target_amount_cents INTEGER CHECK (target_amount_cents IS NULL OR target_amount_cents > 0),
          target_months REAL CHECK (target_months IS NULL OR target_months > 0),
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          CHECK (
            (target_mode = 'fixed_amount' AND target_amount_cents IS NOT NULL AND target_months IS NULL)
            OR
            (target_mode = 'months_of_fixed_expenses' AND target_months IS NOT NULL AND target_amount_cents IS NULL)
          )
        );

        CREATE TABLE IF NOT EXISTS goal_transactions (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          goal_id INTEGER NOT NULL REFERENCES goals(id) ON DELETE CASCADE,
          type TEXT NOT NULL CHECK (type IN ('deposit', 'withdraw')),
          amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
          occurred_on TEXT NOT NULL,
          note TEXT NOT NULL DEFAULT '',
          created_at TEXT NOT NULL
        );

        CREATE INDEX IF NOT EXISTS idx_goal_transactions_goal_occurred
          ON goal_transactions (goal_id, occurred_on);
      `);
    },
  },
  {
    version: 4,
    name: "add_goal_monthly_contribution",
    up: (db) => {
      const cols = db
        .prepare("PRAGMA table_info(goals)")
        .all() as Array<{ name: string }>;
      if (!cols.some((col) => col.name === "monthly_contribution_cents")) {
        db.exec(`
          ALTER TABLE goals
          ADD COLUMN monthly_contribution_cents INTEGER
          CHECK (monthly_contribution_cents IS NULL OR monthly_contribution_cents > 0);
        `);
      }
    },
  },
];

/**
 * Ensures the `schema_migrations` metadata table exists and applies any pending
 * versioned migrations in ascending version order, idempotently.
 */
export function runMigrations(
  db: DatabaseSync,
  migrations: Migration[] = MIGRATIONS,
): number[] {
  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      applied_at TEXT NOT NULL
    );
  `);

  const appliedRows = db
    .prepare("SELECT version FROM schema_migrations")
    .all() as Array<{ version: number }>;
  const appliedVersions = new Set(appliedRows.map((row) => row.version));

  const sorted = [...migrations].sort((a, b) => a.version - b.version);
  const insertMigration = db.prepare(
    "INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)",
  );

  const newlyApplied: number[] = [];

  for (const migration of sorted) {
    if (appliedVersions.has(migration.version)) {
      continue;
    }

    db.exec("BEGIN");
    try {
      migration.up(db);
      insertMigration.run(
        migration.version,
        migration.name,
        new Date().toISOString(),
      );
      db.exec("COMMIT");
      newlyApplied.push(migration.version);
    } catch (error) {
      if (db.isTransaction) {
        db.exec("ROLLBACK");
      }
      throw error;
    }
  }

  return newlyApplied;
}
