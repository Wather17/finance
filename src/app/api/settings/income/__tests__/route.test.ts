import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { GET as getIncome, PUT as putIncome } from "@/app/api/settings/income/route";
import { closeDb } from "@/lib/db";
import type { IncomeSettingResult } from "@/lib/income";

const tempDirs: string[] = [];

function setupTempDb(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "finance-income-api-"));
  tempDirs.push(dir);
  const dbPath = path.join(dir, "test.db");
  process.env.DATABASE_PATH = dbPath;
  return dbPath;
}

function jsonRequest(body: unknown): Request {
  return new Request("http://localhost/api/settings/income", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

beforeEach(() => {
  setupTempDb();
});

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

describe("API /api/settings/income", () => {
  it("inicia sem renda configurada (null), persiste, atualiza para 0 e limpa", async () => {
    const initialRes = await getIncome();
    expect(initialRes.status).toBe(200);
    const initialBody = (await initialRes.json()) as IncomeSettingResult;
    expect(initialBody).toEqual({
      monthly_net_income_cents: null,
      updated_at: null,
    });

    const putRes = await putIncome(
      jsonRequest({ monthly_net_income_cents: 650000 }),
    );
    expect(putRes.status).toBe(200);
    const putBody = (await putRes.json()) as IncomeSettingResult;
    expect(putBody.monthly_net_income_cents).toBe(650000);
    expect(putBody.updated_at).toBeTruthy();

    const getAfterPut = await getIncome();
    expect(getAfterPut.status).toBe(200);
    expect((await getAfterPut.json()) as IncomeSettingResult).toEqual(putBody);

    const zeroRes = await putIncome(
      jsonRequest({ monthly_net_income_cents: 0 }),
    );
    expect(zeroRes.status).toBe(200);
    expect(
      ((await zeroRes.json()) as IncomeSettingResult).monthly_net_income_cents,
    ).toBe(0);

    const clearRes = await putIncome(
      jsonRequest({ monthly_net_income_cents: null }),
    );
    expect(clearRes.status).toBe(200);
    expect((await clearRes.json()) as IncomeSettingResult).toEqual({
      monthly_net_income_cents: null,
      updated_at: null,
    });

    const getAfterClear = await getIncome();
    expect((await getAfterClear.json()) as IncomeSettingResult).toEqual({
      monthly_net_income_cents: null,
      updated_at: null,
    });
  });

  it("rejeita JSON malformado e entradas inválidas com HTTP 400", async () => {
    const badJsonRes = await putIncome(jsonRequest("{invalido"));
    expect(badJsonRes.status).toBe(400);

    const invalidPayloads: unknown[] = [
      [],
      {},
      { monthly_net_income_cents: -1 },
      { monthly_net_income_cents: -5000 },
      { monthly_net_income_cents: 5000.5 },
      { monthly_net_income_cents: "500000" },
      { monthly_net_income_cents: true },
    ];

    for (const payload of invalidPayloads) {
      const res = await putIncome(jsonRequest(payload));
      expect(res.status).toBe(400);
    }
  });
});
