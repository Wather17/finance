import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterEach, describe, expect, it } from "vitest";
import { closeDb, getDb, openDatabase, resolveDatabasePath } from "@/lib/db";
import { MIGRATIONS, runMigrations, type Migration } from "@/lib/migrations";

const tempDirs: string[] = [];

function makeTempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "finance-db-test-"));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  closeDb();
  delete process.env.DATABASE_PATH;
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
});

describe("resolveDatabasePath", () => {
  it("usa ./data/finance.db por padrão quando DATABASE_PATH não está definida", () => {
    delete process.env.DATABASE_PATH;
    expect(resolveDatabasePath()).toBe(
      path.resolve(process.cwd(), "./data/finance.db"),
    );
  });

  it("preserva :memory: e caminhos customizados via DATABASE_PATH", () => {
    expect(resolveDatabasePath(":memory:")).toBe(":memory:");
    expect(resolveDatabasePath("  ")).toBe(
      path.resolve(process.cwd(), "./data/finance.db"),
    );
    expect(resolveDatabasePath("/tmp/custom.db")).toBe("/tmp/custom.db");
  });
});

describe("openDatabase e getDb", () => {
  it("cria diretório pai automaticamente, ativa pragmas e aplica migrations", () => {
    const dir = makeTempDir();
    const dbPath = path.join(dir, "nested", "sub", "finance.db");

    const db = openDatabase(dbPath);
    try {
      expect(fs.existsSync(dbPath)).toBe(true);

      const fk = db.prepare("PRAGMA foreign_keys").get() as {
        foreign_keys: number;
      };
      expect(fk.foreign_keys).toBe(1);

      const journal = db.prepare("PRAGMA journal_mode").get() as {
        journal_mode: string;
      };
      expect(journal.journal_mode.toLowerCase()).toBe("wal");

      const tables = db
        .prepare(
          "SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name",
        )
        .all() as Array<{ name: string }>;
      expect(tables.map((t) => t.name)).toEqual(
        expect.arrayContaining([
          "fixed_expenses",
          "goal_transactions",
          "goals",
          "schema_migrations",
          "settings",
        ]),
      );

      const indexes = db
        .prepare(
          "SELECT name FROM sqlite_master WHERE type = 'index' AND tbl_name = 'goal_transactions'",
        )
        .all() as Array<{ name: string }>;
      expect(indexes.map((i) => i.name)).toContain(
        "idx_goal_transactions_goal_occurred",
      );

      const settingsCols = db
        .prepare("PRAGMA table_info(settings)")
        .all() as Array<{ name: string; pk: number; notnull: number }>;
      expect(settingsCols.map((c) => c.name)).toEqual([
        "key",
        "value",
        "updated_at",
      ]);

      const seededRates = db
        .prepare(
          "SELECT key, value FROM settings WHERE key IN ('exchange_rate_USD', 'exchange_rate_EUR') ORDER BY key",
        )
        .all() as Array<{ key: string; value: string }>;
      expect(seededRates).toEqual([
        { key: "exchange_rate_EUR", value: "6.20" },
        { key: "exchange_rate_USD", value: "5.80" },
      ]);
    } finally {
      db.close();
    }
  });

  it("reutiliza singleton quando DATABASE_PATH é igual e reabre se mudar", () => {
    const dir = makeTempDir();
    const pathA = path.join(dir, "a.db");
    const pathB = path.join(dir, "b.db");

    process.env.DATABASE_PATH = pathA;
    const dbA1 = getDb();
    const dbA2 = getDb();
    expect(dbA1).toBe(dbA2);

    process.env.DATABASE_PATH = pathB;
    const dbB = getDb();
    expect(dbA1.isOpen).toBe(false);
    expect(dbB.isOpen).toBe(true);
    expect(dbB === dbA1).toBe(false);
    expect(dbB.location()).toBe(pathB);
  });
});

describe("runMigrations", () => {
  it("é idempotente e não reaplica migrations já registradas", () => {
    const db = new DatabaseSync(":memory:");
    try {
      const firstRun = runMigrations(db);
      expect(firstRun).toEqual(MIGRATIONS.map((m) => m.version));

      const secondRun = runMigrations(db);
      expect(secondRun).toEqual([]);

      const count = db
        .prepare("SELECT COUNT(*) AS total FROM schema_migrations")
        .get() as { total: number };
      expect(count.total).toBe(MIGRATIONS.length);
    } finally {
      db.close();
    }
  });

  it("faz rollback se uma migration falhar sem deixar estado parcial", () => {
    const db = new DatabaseSync(":memory:");
    try {
      const failingMigrations: Migration[] = [
        ...MIGRATIONS,
        {
          version: 99,
          name: "broken_migration",
          up: (conn) => {
            conn.exec("CREATE TABLE partial_table (id INTEGER PRIMARY KEY);");
            throw new Error("falha simulada na migration");
          },
        },
      ];

      expect(() => runMigrations(db, failingMigrations)).toThrow(
        "falha simulada na migration",
      );

      const partial = db
        .prepare(
          "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'partial_table'",
        )
        .get();
      expect(partial).toBeUndefined();

      const migration99 = db
        .prepare("SELECT version FROM schema_migrations WHERE version = 99")
        .get();
      expect(migration99).toBeUndefined();
      expect(db.isTransaction).toBe(false);
    } finally {
      db.close();
    }
  });

  it("não sobrescreve taxas de câmbio já editadas pelo usuário ao aplicar migration v2", () => {
    const db = new DatabaseSync(":memory:");
    try {
      runMigrations(db, [MIGRATIONS[0]!]);
      db.prepare(
        "INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?)",
      ).run("exchange_rate_USD", "6.05", "2026-01-01T00:00:00.000Z");

      const applied = runMigrations(db, MIGRATIONS);
      expect(applied).toEqual(MIGRATIONS.slice(1).map((m) => m.version));

      const rows = db
        .prepare(
          "SELECT key, value FROM settings WHERE key IN ('exchange_rate_USD', 'exchange_rate_EUR') ORDER BY key",
        )
        .all() as Array<{ key: string; value: string }>;
      expect(rows).toEqual([
        { key: "exchange_rate_EUR", value: "6.20" },
        { key: "exchange_rate_USD", value: "6.05" },
      ]);
    } finally {
      db.close();
    }
  });

  it("aplica migration v4 em banco v3 existente preservando caixinhas e validando CHECK > 0", () => {
    const db = new DatabaseSync(":memory:");
    try {
      const v1to3 = MIGRATIONS.filter((m) => m.version <= 3);
      expect(runMigrations(db, v1to3)).toEqual([1, 2, 3]);

      db.prepare(
        `INSERT INTO goals (
          name,
          kind,
          target_mode,
          target_amount_cents,
          target_months,
          created_at,
          updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      ).run(
        "Reserva Pré-v4",
        "emergency_fund",
        "months_of_fixed_expenses",
        null,
        6,
        "2026-01-01T00:00:00.000Z",
        "2026-01-01T00:00:00.000Z",
      );

      expect(runMigrations(db, MIGRATIONS)).toEqual([4]);
      expect(runMigrations(db, MIGRATIONS)).toEqual([]);

      const existing = db
        .prepare(
          "SELECT name, monthly_contribution_cents FROM goals WHERE name = ?",
        )
        .get("Reserva Pré-v4") as {
        name: string;
        monthly_contribution_cents: number | null;
      };
      expect(existing).toEqual({
        name: "Reserva Pré-v4",
        monthly_contribution_cents: null,
      });

      expect(() =>
        db
          .prepare("UPDATE goals SET monthly_contribution_cents = 0 WHERE name = ?")
          .run("Reserva Pré-v4"),
      ).toThrow();
    } finally {
      db.close();
    }
  });
});
