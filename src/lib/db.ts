import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { runMigrations } from "@/lib/migrations";

const DEFAULT_DATABASE_PATH = "./data/finance.db";

interface GlobalDbState {
  db: DatabaseSync;
  path: string;
}

declare global {
  var __financeDbState: GlobalDbState | undefined;
}

/**
 * Resolves the target SQLite path from `DATABASE_PATH` (defaulting to `./data/finance.db`).
 * Preserves `:memory:` and `file::memory:` as in-memory identifiers.
 */
export function resolveDatabasePath(rawPath = process.env.DATABASE_PATH): string {
  const trimmed = rawPath?.trim();
  const target = trimmed && trimmed.length > 0 ? trimmed : DEFAULT_DATABASE_PATH;

  if (target === ":memory:" || target.startsWith("file::memory:")) {
    return target;
  }

  return path.resolve(/*turbopackIgnore: true*/ process.cwd(), target);
}

/**
 * Opens a new `DatabaseSync` connection with required pragmas and applies
 * pending migrations. Creates parent directories automatically for file-backed DBs.
 */
export function openDatabase(rawPath?: string): DatabaseSync {
  const resolvedPath = resolveDatabasePath(rawPath);

  if (
    resolvedPath !== ":memory:" &&
    !resolvedPath.startsWith("file::memory:")
  ) {
    fs.mkdirSync(path.dirname(resolvedPath), { recursive: true });
  }

  const db = new DatabaseSync(resolvedPath);
  db.exec("PRAGMA foreign_keys = ON;");
  db.exec("PRAGMA journal_mode = WAL;");
  runMigrations(db);
  return db;
}

/**
 * Returns the shared SQLite connection (reusing the `globalThis` singleton across
 * Next.js HMR reloads while reopening if `DATABASE_PATH` changes).
 */
export function getDb(): DatabaseSync {
  const targetPath = resolveDatabasePath();
  const existing = globalThis.__financeDbState;

  if (existing && existing.db.isOpen && existing.path === targetPath) {
    return existing.db;
  }

  if (existing && existing.db.isOpen) {
    existing.db.close();
  }

  const db = openDatabase(targetPath);
  globalThis.__financeDbState = { db, path: targetPath };
  return db;
}

/**
 * Closes the cached singleton connection if open (primarily for test cleanup).
 */
export function closeDb(): void {
  const existing = globalThis.__financeDbState;
  if (existing?.db.isOpen) {
    existing.db.close();
  }
  globalThis.__financeDbState = undefined;
}
