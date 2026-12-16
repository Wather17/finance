import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { POST as createExpense } from "@/app/api/fixed-expenses/route";
import { PATCH as patchExpense } from "@/app/api/fixed-expenses/[id]/route";
import { GET as getGoals, POST as createGoal } from "@/app/api/goals/route";
import {
  DELETE as deleteGoal,
  PATCH as patchGoal,
} from "@/app/api/goals/[id]/route";
import {
  GET as getTransactions,
  POST as createTransaction,
} from "@/app/api/goals/[id]/transactions/route";
import { DELETE as deleteTransaction } from "@/app/api/goals/[id]/transactions/[txId]/route";
import { closeDb, getDb } from "@/lib/db";
import type { GoalTransactionRecord, GoalWithDerived } from "@/lib/goals";
import type { GoalsOverview } from "@/lib/goals-repository";

const tempDirs: string[] = [];

function setupTempDb(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "finance-goals-api-"));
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

describe("API /api/goals e /api/goals/[id]/transactions", () => {
  it("retorna lista vazia e trata custo fixo zero sem NaN ou divisão por zero", async () => {
    const initialRes = await getGoals();
    expect(initialRes.status).toBe(200);
    const initial = (await initialRes.json()) as GoalsOverview;
    expect(initial.items).toEqual([]);
    expect(initial.monthly_fixed_total_brl_cents).toBe(0);

    const createRes = await createGoal(
      jsonRequest("http://localhost/api/goals", "POST", {
        name: "Reserva de Emergência",
        kind: "emergency_fund",
        target_mode: "months_of_fixed_expenses",
        target_months: 6,
      }),
    );
    expect(createRes.status).toBe(201);
    const created = (await createRes.json()) as { item: GoalWithDerived };
    expect(created.item.effective_target_cents).toBe(0);
    expect(created.item.progress_percent).toBe(0);
    expect(created.item.months_covered).toBeNull();
  });

  it("recalcula metas em meses e cobertura automaticamente quando despesas fixas mudam", async () => {
    const goalRes = await createGoal(
      jsonRequest("http://localhost/api/goals", "POST", {
        name: "Reserva",
        kind: "emergency_fund",
        target_mode: "months_of_fixed_expenses",
        target_months: 6,
      }),
    );
    const { item: goal } = (await goalRes.json()) as { item: GoalWithDerived };

    // Aporte de R$ 6.000,00
    await createTransaction(
      jsonRequest(
        `http://localhost/api/goals/${goal.id}/transactions`,
        "POST",
        {
          type: "deposit",
          amount_cents: 600000,
          occurred_on: "2026-03-01",
        },
      ),
      { params: Promise.resolve({ id: String(goal.id) }) },
    );

    // Cadastra despesa fixa de R$ 2.000,00/mês
    const expRes = await createExpense(
      jsonRequest("http://localhost/api/fixed-expenses", "POST", {
        name: "Aluguel",
        amount_cents: 200000,
        currency: "BRL",
        billing_cycle: "monthly",
        due_day: 5,
      }),
    );
    const expBody = (await expRes.json()) as { item: { id: number } };

    const overview1 = (await (await getGoals()).json()) as GoalsOverview;
    expect(overview1.monthly_fixed_total_brl_cents).toBe(200000);
    expect(overview1.items[0]?.effective_target_cents).toBe(1200000);
    expect(overview1.items[0]?.months_covered).toBe(3);
    expect(overview1.items[0]?.progress_percent).toBe(50);

    // Pausar despesa fixa volta custo mensal para 0 e zera meta efetiva / cobertura null
    await patchExpense(
      jsonRequest(
        `http://localhost/api/fixed-expenses/${expBody.item.id}`,
        "PATCH",
        { status: "paused" },
      ),
      { params: Promise.resolve({ id: String(expBody.item.id) }) },
    );

    const overview2 = (await (await getGoals()).json()) as GoalsOverview;
    expect(overview2.monthly_fixed_total_brl_cents).toBe(0);
    expect(overview2.items[0]?.effective_target_cents).toBe(0);
    expect(overview2.items[0]?.months_covered).toBeNull();
  });

  it("bloqueia resgate acima do saldo e exclusão de aporte com saldo dependente", async () => {
    const goalRes = await createGoal(
      jsonRequest("http://localhost/api/goals", "POST", {
        name: "Notebook",
        kind: "custom",
        target_mode: "fixed_amount",
        target_amount_cents: 500000,
      }),
    );
    const { item: goal } = (await goalRes.json()) as { item: GoalWithDerived };

    // Aporte 1: R$ 1.000,00 em 2026-03-01
    const dep1Res = await createTransaction(
      jsonRequest(
        `http://localhost/api/goals/${goal.id}/transactions`,
        "POST",
        {
          type: "deposit",
          amount_cents: 100000,
          occurred_on: "2026-03-01",
          note: "Primeiro aporte",
        },
      ),
      { params: Promise.resolve({ id: String(goal.id) }) },
    );
    expect(dep1Res.status).toBe(201);
    const dep1 = (await dep1Res.json()) as {
      transaction: GoalTransactionRecord;
    };

    // Aporte 2: R$ 500,00 em 2026-03-10
    const dep2Res = await createTransaction(
      jsonRequest(
        `http://localhost/api/goals/${goal.id}/transactions`,
        "POST",
        {
          type: "deposit",
          amount_cents: 50000,
          occurred_on: "2026-03-10",
          note: "Segundo aporte",
        },
      ),
      { params: Promise.resolve({ id: String(goal.id) }) },
    );
    expect(dep2Res.status).toBe(201);
    const dep2 = (await dep2Res.json()) as {
      transaction: GoalTransactionRecord;
    };

    // Resgate maior que saldo (R$ 2.000,00 > R$ 1.500,00) -> 400
    const overWithdrawRes = await createTransaction(
      jsonRequest(
        `http://localhost/api/goals/${goal.id}/transactions`,
        "POST",
        {
          type: "withdraw",
          amount_cents: 200000,
          occurred_on: "2026-03-11",
        },
      ),
      { params: Promise.resolve({ id: String(goal.id) }) },
    );
    expect(overWithdrawRes.status).toBe(400);
    const overWithdrawBody = (await overWithdrawRes.json()) as {
      error: string;
    };
    expect(overWithdrawBody.error).toContain("Saldo insuficiente na caixinha");

    // Resgate válido de R$ 800,00 -> saldo fica R$ 700,00
    const validWithdrawRes = await createTransaction(
      jsonRequest(
        `http://localhost/api/goals/${goal.id}/transactions`,
        "POST",
        {
          type: "withdraw",
          amount_cents: 80000,
          occurred_on: "2026-03-12",
          note: "Compra parcial",
        },
      ),
      { params: Promise.resolve({ id: String(goal.id) }) },
    );
    expect(validWithdrawRes.status).toBe(201);
    const afterWithdraw = (await validWithdrawRes.json()) as {
      goal: GoalWithDerived;
    };
    expect(afterWithdraw.goal.current_balance_cents).toBe(70000);

    // Histórico ordenado por occurred_on DESC, created_at DESC
    const historyRes = await getTransactions(
      new Request(`http://localhost/api/goals/${goal.id}/transactions`),
      { params: Promise.resolve({ id: String(goal.id) }) },
    );
    expect(historyRes.status).toBe(200);
    const history = (await historyRes.json()) as {
      items: GoalTransactionRecord[];
    };
    expect(history.items.map((t) => t.occurred_on)).toEqual([
      "2026-03-12",
      "2026-03-10",
      "2026-03-01",
    ]);

    // Excluir Aporte 1 (R$ 1.000,00) deixaria saldo em -R$ 300,00 -> bloqueado (400)
    const delDep1Res = await deleteTransaction(
      new Request(
        `http://localhost/api/goals/${goal.id}/transactions/${dep1.transaction.id}`,
        { method: "DELETE" },
      ),
      {
        params: Promise.resolve({
          id: String(goal.id),
          txId: String(dep1.transaction.id),
        }),
      },
    );
    expect(delDep1Res.status).toBe(400);

    // Excluir Aporte 2 (R$ 500,00) deixa saldo em R$ 200,00 -> permitido (200)
    const delDep2Res = await deleteTransaction(
      new Request(
        `http://localhost/api/goals/${goal.id}/transactions/${dep2.transaction.id}`,
        { method: "DELETE" },
      ),
      {
        params: Promise.resolve({
          id: String(goal.id),
          txId: String(dep2.transaction.id),
        }),
      },
    );
    expect(delDep2Res.status).toBe(200);
    const afterDelDep2 = (await delDep2Res.json()) as { goal: GoalWithDerived };
    expect(afterDelDep2.goal.current_balance_cents).toBe(20000);
  });

  it("alterna target_mode no PATCH sem deixar campos órfãos e exclui em cascata", async () => {
    const createRes = await createGoal(
      jsonRequest("http://localhost/api/goals", "POST", {
        name: "Viagem",
        kind: "custom",
        target_mode: "fixed_amount",
        target_amount_cents: 1000000,
      }),
    );
    const { item: goal } = (await createRes.json()) as { item: GoalWithDerived };

    await createTransaction(
      jsonRequest(
        `http://localhost/api/goals/${goal.id}/transactions`,
        "POST",
        {
          type: "deposit",
          amount_cents: 250000,
          occurred_on: "2026-03-01",
        },
      ),
      { params: Promise.resolve({ id: String(goal.id) }) },
    );

    // Troca para months_of_fixed_expenses e limpa target_amount_cents
    const patchRes = await patchGoal(
      jsonRequest(`http://localhost/api/goals/${goal.id}`, "PATCH", {
        name: "Reserva Secundária",
        kind: "emergency_fund",
        target_mode: "months_of_fixed_expenses",
        target_months: 3.5,
      }),
      { params: Promise.resolve({ id: String(goal.id) }) },
    );
    expect(patchRes.status).toBe(200);
    const patched = (await patchRes.json()) as { item: GoalWithDerived };
    expect(patched.item.name).toBe("Reserva Secundária");
    expect(patched.item.kind).toBe("emergency_fund");
    expect(patched.item.target_mode).toBe("months_of_fixed_expenses");
    expect(patched.item.target_amount_cents).toBeNull();
    expect(patched.item.target_months).toBe(3.5);

    // Simula reload do servidor fechando o banco
    closeDb();
    const afterReload = (await (await getGoals()).json()) as GoalsOverview;
    expect(afterReload.items).toHaveLength(1);
    expect(afterReload.items[0]?.current_balance_cents).toBe(250000);

    // Exclusão em cascata remove goal e goal_transactions
    const deleteRes = await deleteGoal(
      new Request(`http://localhost/api/goals/${goal.id}`, { method: "DELETE" }),
      { params: Promise.resolve({ id: String(goal.id) }) },
    );
    expect(deleteRes.status).toBe(200);

    const txCount = getDb()
      .prepare("SELECT COUNT(*) AS total FROM goal_transactions WHERE goal_id = ?")
      .get(goal.id) as { total: number };
    expect(txCount.total).toBe(0);

    const secondDeleteRes = await deleteGoal(
      new Request(`http://localhost/api/goals/${goal.id}`, { method: "DELETE" }),
      { params: Promise.resolve({ id: String(goal.id) }) },
    );
    expect(secondDeleteRes.status).toBe(404);
  });

  it("retorna 400 e 404 apropriados para IDs inválidos, JSON malformado e recursos inexistentes", async () => {
    const badGoal = await createGoal(
      jsonRequest("http://localhost/api/goals", "POST", "{bad-json"),
    );
    expect(badGoal.status).toBe(400);

    const invalidPayload = await createGoal(
      jsonRequest("http://localhost/api/goals", "POST", {
        name: "",
        kind: "unknown",
        target_mode: "fixed_amount",
        target_amount_cents: 0,
      }),
    );
    expect(invalidPayload.status).toBe(400);

    const notFoundPatch = await patchGoal(
      jsonRequest("http://localhost/api/goals/9999", "PATCH", { name: "X" }),
      { params: Promise.resolve({ id: "9999" }) },
    );
    expect(notFoundPatch.status).toBe(404);

    const invalidIdTx = await getTransactions(
      new Request("http://localhost/api/goals/abc/transactions"),
      { params: Promise.resolve({ id: "abc" }) },
    );
    expect(invalidIdTx.status).toBe(400);

    const notFoundTxList = await getTransactions(
      new Request("http://localhost/api/goals/9999/transactions"),
      { params: Promise.resolve({ id: "9999" }) },
    );
    expect(notFoundTxList.status).toBe(404);

    const notFoundTxDel = await deleteTransaction(
      new Request("http://localhost/api/goals/9999/transactions/1", {
        method: "DELETE",
      }),
      { params: Promise.resolve({ id: "9999", txId: "1" }) },
    );
    expect(notFoundTxDel.status).toBe(404);

    const invalidIdPatch = await patchGoal(
      jsonRequest("http://localhost/api/goals/abc", "PATCH", { name: "X" }),
      { params: Promise.resolve({ id: "abc" }) },
    );
    expect(invalidIdPatch.status).toBe(400);

    const malformedJsonPatch = await patchGoal(
      jsonRequest("http://localhost/api/goals/1", "PATCH", "{bad-json"),
      { params: Promise.resolve({ id: "1" }) },
    );
    expect(malformedJsonPatch.status).toBe(400);

    const invalidIdDelete = await deleteGoal(
      new Request("http://localhost/api/goals/abc", { method: "DELETE" }),
      { params: Promise.resolve({ id: "abc" }) },
    );
    expect(invalidIdDelete.status).toBe(400);

    const createdGoalRes = await createGoal(
      jsonRequest("http://localhost/api/goals", "POST", {
        name: "Fundo",
        kind: "custom",
        target_mode: "fixed_amount",
        target_amount_cents: 100000,
      }),
    );
    expect(createdGoalRes.status).toBe(201);
    const createdGoal = (await createdGoalRes.json()) as { item: GoalWithDerived };

    const invalidPayloadPatch = await patchGoal(
      jsonRequest(`http://localhost/api/goals/${createdGoal.item.id}`, "PATCH", {
        name: "",
      }),
      { params: Promise.resolve({ id: String(createdGoal.item.id) }) },
    );
    expect(invalidPayloadPatch.status).toBe(400);

    const invalidIdPostTx = await createTransaction(
      jsonRequest("http://localhost/api/goals/abc/transactions", "POST", {
        type: "deposit",
        amount_cents: 1000,
        occurred_on: "2026-03-01",
      }),
      { params: Promise.resolve({ id: "abc" }) },
    );
    expect(invalidIdPostTx.status).toBe(400);

    const malformedPostTx = await createTransaction(
      jsonRequest(
        `http://localhost/api/goals/${createdGoal.item.id}/transactions`,
        "POST",
        "{bad-json",
      ),
      { params: Promise.resolve({ id: String(createdGoal.item.id) }) },
    );
    expect(malformedPostTx.status).toBe(400);

    const invalidPayloadPostTx = await createTransaction(
      jsonRequest(
        `http://localhost/api/goals/${createdGoal.item.id}/transactions`,
        "POST",
        { type: "invalid", amount_cents: -1 },
      ),
      { params: Promise.resolve({ id: String(createdGoal.item.id) }) },
    );
    expect(invalidPayloadPostTx.status).toBe(400);

    const notFoundPostTx = await createTransaction(
      jsonRequest("http://localhost/api/goals/9999/transactions", "POST", {
        type: "deposit",
        amount_cents: 1000,
        occurred_on: "2026-03-01",
      }),
      { params: Promise.resolve({ id: "9999" }) },
    );
    expect(notFoundPostTx.status).toBe(404);
  });

  it("persiste, calcula projeção, atualiza, limpa para null e rejeita monthly_contribution_cents inválido", async () => {
    await createExpense(
      jsonRequest("http://localhost/api/fixed-expenses", "POST", {
        name: "Aluguel",
        amount_cents: 100000,
        currency: "BRL",
        billing_cycle: "monthly",
        due_day: 5,
      }),
    );

    // Valor inválido (<= 0 ou decimal) -> 400
    const badZero = await createGoal(
      jsonRequest("http://localhost/api/goals", "POST", {
        name: "Reserva",
        kind: "emergency_fund",
        target_mode: "months_of_fixed_expenses",
        target_months: 6,
        monthly_contribution_cents: 0,
      }),
    );
    expect(badZero.status).toBe(400);

    const badFloat = await createGoal(
      jsonRequest("http://localhost/api/goals", "POST", {
        name: "Reserva",
        kind: "emergency_fund",
        target_mode: "months_of_fixed_expenses",
        target_months: 6,
        monthly_contribution_cents: 150.5,
      }),
    );
    expect(badFloat.status).toBe(400);

    // Criação com R$ 150,00/mês para meta de R$ 6.000,00 -> 40 meses
    const createRes = await createGoal(
      jsonRequest("http://localhost/api/goals", "POST", {
        name: "Reserva",
        kind: "emergency_fund",
        target_mode: "months_of_fixed_expenses",
        target_months: 6,
        monthly_contribution_cents: 15000,
      }),
    );
    expect(createRes.status).toBe(201);
    const created = (await createRes.json()) as {
      item: GoalWithDerived;
      summary: GoalsOverview["summary"];
    };
    expect(created.item.monthly_contribution_cents).toBe(15000);
    expect(created.item.remaining_to_target_cents).toBe(600000);
    expect(created.item.estimated_months_to_target).toBe(40);
    expect(created.summary.total_planned_monthly_contribution_cents).toBe(15000);
    expect(created.summary.emergency_fund_estimated_months).toBe(40);

    // Atualiza para R$ 250,00/mês -> 24 meses
    const patchAmount = await patchGoal(
      jsonRequest(`http://localhost/api/goals/${created.item.id}`, "PATCH", {
        monthly_contribution_cents: 25000,
      }),
      { params: Promise.resolve({ id: String(created.item.id) }) },
    );
    expect(patchAmount.status).toBe(200);
    const updatedBody = (await patchAmount.json()) as { item: GoalWithDerived };
    expect(updatedBody.item.monthly_contribution_cents).toBe(25000);
    expect(updatedBody.item.estimated_months_to_target).toBe(24);

    // Limpa aporte mensal planejado para null -> estimated_months_to_target: null
    const patchNull = await patchGoal(
      jsonRequest(`http://localhost/api/goals/${created.item.id}`, "PATCH", {
        monthly_contribution_cents: null,
      }),
      { params: Promise.resolve({ id: String(created.item.id) }) },
    );
    expect(patchNull.status).toBe(200);
    const clearedBody = (await patchNull.json()) as {
      item: GoalWithDerived;
      summary: GoalsOverview["summary"];
    };
    expect(clearedBody.item.monthly_contribution_cents).toBeNull();
    expect(clearedBody.item.estimated_months_to_target).toBeNull();
    expect(clearedBody.summary.total_planned_monthly_contribution_cents).toBe(0);

    // Confirma persistência do null após fechar e reabrir o banco
    closeDb();
    const afterReload = (await (await getGoals()).json()) as GoalsOverview;
    expect(afterReload.items[0]?.monthly_contribution_cents).toBeNull();
  });
});
