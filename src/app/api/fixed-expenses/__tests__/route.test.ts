import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  GET as getExpenses,
  POST as createExpense,
} from "@/app/api/fixed-expenses/route";
import {
  DELETE as deleteExpense,
  PATCH as patchExpense,
} from "@/app/api/fixed-expenses/[id]/route";
import {
  GET as getRates,
  PUT as putRates,
} from "@/app/api/settings/exchange-rates/route";
import { closeDb } from "@/lib/db";
import type { FixedExpensesOverview } from "@/lib/expenses-repository";

const tempDirs: string[] = [];

function setupTempDb(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "finance-expenses-api-"));
  tempDirs.push(dir);
  const dbPath = path.join(dir, "test.db");
  process.env.DATABASE_PATH = dbPath;
  return dbPath;
}

function jsonRequest(
  url: string,
  method: string,
  body: unknown,
): Request {
  return new Request(url, {
    method,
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

describe("API /api/fixed-expenses e /api/settings/exchange-rates", () => {
  it("inicia vazio com taxas padrão semeadas pela migration", async () => {
    const response = await getExpenses(
      new Request("http://localhost/api/fixed-expenses"),
    );
    expect(response.status).toBe(200);

    const data = (await response.json()) as FixedExpensesOverview;
    expect(data.items).toEqual([]);
    expect(data.summary.total_monthly_brl_cents).toBe(0);
    expect(data.summary.total_annual_brl_cents).toBe(0);
    expect(data.exchange_rates.USD).toBe(5.8);
    expect(data.exchange_rates.EUR).toBe(6.2);
  });

  it("cria, lista, pausa, reativa, edita e exclui despesas recalculando totais", async () => {
    const createBrlRes = await createExpense(
      jsonRequest("http://localhost/api/fixed-expenses", "POST", {
        name: "Internet Fibra",
        amount_cents: 12000,
        currency: "BRL",
        billing_cycle: "monthly",
        due_day: 10,
        notes: "Plano residencial",
      }),
    );
    expect(createBrlRes.status).toBe(201);
    const createdBrl = (await createBrlRes.json()) as {
      item: { id: number; monthly_brl_cents: number };
      summary: FixedExpensesOverview["summary"];
    };
    expect(createdBrl.item.monthly_brl_cents).toBe(12000);
    expect(createdBrl.summary.total_monthly_brl_cents).toBe(12000);

    const createUsdRes = await createExpense(
      jsonRequest("http://localhost/api/fixed-expenses", "POST", {
        name: "Assinatura USD",
        amount_cents: 2000,
        currency: "USD",
        billing_cycle: "monthly",
        due_day: 31,
      }),
    );
    expect(createUsdRes.status).toBe(201);
    const createdUsd = (await createUsdRes.json()) as {
      item: { id: number; monthly_brl_cents: number };
      summary: FixedExpensesOverview["summary"];
    };
    // 20.00 USD * 5.80 = 116.00 BRL (11600 cents)
    expect(createdUsd.item.monthly_brl_cents).toBe(11600);
    expect(createdUsd.summary.total_monthly_brl_cents).toBe(23600);
    expect(createdUsd.summary.total_annual_brl_cents).toBe(23600 * 12);

    // Pausar despesa USD exclui imediatamente dos totais, mantendo na lista
    const pauseRes = await patchExpense(
      jsonRequest(
        `http://localhost/api/fixed-expenses/${createdUsd.item.id}`,
        "PATCH",
        { status: "paused" },
      ),
      { params: Promise.resolve({ id: String(createdUsd.item.id) }) },
    );
    expect(pauseRes.status).toBe(200);
    const pausedBody = (await pauseRes.json()) as {
      item: { status: string };
      summary: FixedExpensesOverview["summary"];
    };
    expect(pausedBody.item.status).toBe("paused");
    expect(pausedBody.summary.total_monthly_brl_cents).toBe(12000);
    expect(pausedBody.summary.paused_count).toBe(1);

    const listAfterPauseRes = await getExpenses(
      new Request("http://localhost/api/fixed-expenses?referenceDate=2026-02-01"),
    );
    const listAfterPause =
      (await listAfterPauseRes.json()) as FixedExpensesOverview;
    expect(listAfterPause.items).toHaveLength(2);
    const usdListed = listAfterPause.items.find(
      (i) => i.id === createdUsd.item.id,
    );
    expect(usdListed?.computed_next_due_date).toBe("2026-02-28");

    // Reativar e alterar valor
    const reactivateRes = await patchExpense(
      jsonRequest(
        `http://localhost/api/fixed-expenses/${createdUsd.item.id}`,
        "PATCH",
        { status: "active", amount_cents: 1000 },
      ),
      { params: Promise.resolve({ id: String(createdUsd.item.id) }) },
    );
    expect(reactivateRes.status).toBe(200);
    const reactivatedBody = (await reactivateRes.json()) as {
      summary: FixedExpensesOverview["summary"];
    };
    expect(reactivatedBody.summary.total_monthly_brl_cents).toBe(17800);

    // Excluir
    const deleteRes = await deleteExpense(
      new Request(
        `http://localhost/api/fixed-expenses/${createdBrl.item.id}`,
        { method: "DELETE" },
      ),
      { params: Promise.resolve({ id: String(createdBrl.item.id) }) },
    );
    expect(deleteRes.status).toBe(200);
    const deleteBody = (await deleteRes.json()) as {
      deleted: boolean;
      summary: FixedExpensesOverview["summary"];
    };
    expect(deleteBody.deleted).toBe(true);
    expect(deleteBody.summary.total_monthly_brl_cents).toBe(5800);

    // Segunda exclusão do mesmo ID retorna 404
    const deleteMissingRes = await deleteExpense(
      new Request(
        `http://localhost/api/fixed-expenses/${createdBrl.item.id}`,
        { method: "DELETE" },
      ),
      { params: Promise.resolve({ id: String(createdBrl.item.id) }) },
    );
    expect(deleteMissingRes.status).toBe(404);
  });

  it("retorna 400 e 404 adequados para entradas inválidas e IDs inexistentes", async () => {
    const badPost = await createExpense(
      jsonRequest("http://localhost/api/fixed-expenses", "POST", {
        name: "",
        amount_cents: -50,
        currency: "GBP",
        billing_cycle: "monthly",
      }),
    );
    expect(badPost.status).toBe(400);
    const badBody = (await badPost.json()) as {
      details: Record<string, string>;
    };
    expect(badBody.details.name).toBeDefined();
    expect(badBody.details.amount_cents).toBeDefined();
    expect(badBody.details.currency).toBeDefined();
    expect(badBody.details.due_day).toBeDefined();

    const malformedJsonPost = await createExpense(
      jsonRequest("http://localhost/api/fixed-expenses", "POST", "{bad-json"),
    );
    expect(malformedJsonPost.status).toBe(400);

    const patchNotFound = await patchExpense(
      jsonRequest("http://localhost/api/fixed-expenses/9999", "PATCH", {
        name: "Novo",
      }),
      { params: Promise.resolve({ id: "9999" }) },
    );
    expect(patchNotFound.status).toBe(404);

    const patchInvalidId = await patchExpense(
      jsonRequest("http://localhost/api/fixed-expenses/abc", "PATCH", {
        name: "Novo",
      }),
      { params: Promise.resolve({ id: "abc" }) },
    );
    expect(patchInvalidId.status).toBe(400);

    const patchMalformedJson = await patchExpense(
      jsonRequest("http://localhost/api/fixed-expenses/1", "PATCH", "{bad-json"),
      { params: Promise.resolve({ id: "1" }) },
    );
    expect(patchMalformedJson.status).toBe(400);

    const createdRes = await createExpense(
      jsonRequest("http://localhost/api/fixed-expenses", "POST", {
        name: "Streaming",
        amount_cents: 3000,
        currency: "BRL",
        billing_cycle: "monthly",
        due_day: 12,
      }),
    );
    expect(createdRes.status).toBe(201);
    const created = (await createdRes.json()) as { item: { id: number } };

    const patchInvalidBody = await patchExpense(
      jsonRequest(
        `http://localhost/api/fixed-expenses/${created.item.id}`,
        "PATCH",
        { amount_cents: -10 },
      ),
      { params: Promise.resolve({ id: String(created.item.id) }) },
    );
    expect(patchInvalidBody.status).toBe(400);

    const deleteInvalidId = await deleteExpense(
      new Request("http://localhost/api/fixed-expenses/abc", {
        method: "DELETE",
      }),
      { params: Promise.resolve({ id: "abc" }) },
    );
    expect(deleteInvalidId.status).toBe(400);
  });

  it("atualiza e persiste taxas de câmbio recalculando totais após reabrir o banco", async () => {
    await createExpense(
      jsonRequest("http://localhost/api/fixed-expenses", "POST", {
        name: "SaaS EUR",
        amount_cents: 1000,
        currency: "EUR",
        billing_cycle: "monthly",
        due_day: 5,
      }),
    );

    const initialRatesRes = await getRates();
    expect(initialRatesRes.status).toBe(200);
    const initialRates = (await initialRatesRes.json()) as {
      USD: number;
      EUR: number;
    };
    expect(initialRates.EUR).toBe(6.2);

    const malformedRateRes = await putRates(
      jsonRequest("http://localhost/api/settings/exchange-rates", "PUT", "{bad"),
    );
    expect(malformedRateRes.status).toBe(400);

    const invalidRateRes = await putRates(
      jsonRequest("http://localhost/api/settings/exchange-rates", "PUT", {
        USD: 0,
        EUR: "invalido",
      }),
    );
    expect(invalidRateRes.status).toBe(400);

    const negativeRateRes = await putRates(
      jsonRequest("http://localhost/api/settings/exchange-rates", "PUT", {
        USD: -5.2,
        EUR: 6.5,
      }),
    );
    expect(negativeRateRes.status).toBe(400);

    const validRateRes = await putRates(
      jsonRequest("http://localhost/api/settings/exchange-rates", "PUT", {
        USD: 6.0,
        EUR: 6.5,
      }),
    );
    expect(validRateRes.status).toBe(200);

    // Simula recarga do servidor fechando o singleton do banco
    closeDb();

    const overviewAfterReloadRes = await getExpenses(
      new Request("http://localhost/api/fixed-expenses"),
    );
    expect(overviewAfterReloadRes.status).toBe(200);
    const overviewAfterReload =
      (await overviewAfterReloadRes.json()) as FixedExpensesOverview;

    expect(overviewAfterReload.exchange_rates.USD).toBe(6.0);
    expect(overviewAfterReload.exchange_rates.EUR).toBe(6.5);
    // 10.00 EUR * 6.50 = 65.00 BRL (6500 cents)
    expect(overviewAfterReload.summary.total_monthly_brl_cents).toBe(6500);
    expect(overviewAfterReload.summary.total_annual_brl_cents).toBe(6500 * 12);
  });
});
