import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { GET } from "@/app/api/health/route";
import { closeDb } from "@/lib/db";

const tempDirs: string[] = [];

function makeTempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "finance-health-test-"));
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

describe("GET /api/health", () => {
  it("retorna 200 e { status: 'ok', db: 'connected' } com banco SQLite válido", async () => {
    const dir = makeTempDir();
    const dbPath = path.join(dir, "health.db");
    process.env.DATABASE_PATH = dbPath;

    const response = await GET();
    const body = (await response.json()) as { status: string; db: string };

    expect(response.status).toBe(200);
    expect(body).toEqual({ status: "ok", db: "connected" });
    expect(fs.existsSync(dbPath)).toBe(true);
  });

  it("funciona também com banco :memory:", async () => {
    process.env.DATABASE_PATH = ":memory:";

    const response = await GET();
    const body = (await response.json()) as { status: string; db: string };

    expect(response.status).toBe(200);
    expect(body).toEqual({ status: "ok", db: "connected" });
  });

  it("retorna 500 quando o banco não pode ser aberto", async () => {
    const dir = makeTempDir();
    // Apontar DATABASE_PATH para um diretório existente força falha real no SQLite
    process.env.DATABASE_PATH = dir;

    const response = await GET();
    const body = (await response.json()) as {
      status: string;
      db: string;
      message?: string;
    };

    expect(response.status).toBe(500);
    expect(body.status).toBe("error");
    expect(body.db).toBe("disconnected");
    expect(typeof body.message).toBe("string");
  });
});
