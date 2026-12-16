import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { GET as getDashboard } from "@/app/api/dashboard/route";
import { POST as createExpense } from "@/app/api/fixed-expenses/route";
import { POST as createGoal } from "@/app/api/goals/route";
import { POST as createTransaction } from "@/app/api/goals/[id]/transactions/route";
import { PUT as putIncome } from "@/app/api/settings/income/route";
import type { DashboardSummary } from "@/lib/dashboard";
import { closeDb } from "@/lib/db";

const tempDirs: string[] = [];

function setupTempDb(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "finance-dashboard-api-"));
  tempDirs.push(dir);
  const dbPath = path.join(dir, "test.db");
  process.env.DATABASE_PATH = dbPath;
  return dbPath;
}

function jsonRequest(url: string, method: string, body: unknown): Request {
  return new Request(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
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

describe("API /api/dashboard", () => {
  it("consolida despesas, vencimentos e caixinhas do SQLite e valida referenceDate", async () => {
    const invalidDateRes = await getDashboard(
      new Request("http://localhost/api/dashboard?referenceDate=invalida"),
    );
    expect(invalidDateRes.status).toBe(400);

    await createExpense(
      jsonRequest("http://localhost/api/fixed-expenses", "POST", {
        name: "Internet",
        amount_cents: 10000,
        currency: "BRL",
        billing_cycle: "monthly",
        due_day: 5,
      }),
    );

    const goalRes = await createGoal(
      jsonRequest("http://localhost/api/goals", "POST", {
        name: "Reserva de Emergência",
        kind: "emergency_fund",
        target_mode: "months_of_fixed_expenses",
        target_months: 6,
      }),
    );
    const { item: goal } = (await goalRes.json()) as { item: { id: number } };

    await createTransaction(
      jsonRequest(
        `http://localhost/api/goals/${goal.id}/transactions`,
        "POST",
        {
          type: "deposit",
          amount_cents: 35000,
          occurred_on: "2026-03-01",
        },
      ),
      { params: Promise.resolve({ id: String(goal.id) }) },
    );

    const res = await getDashboard(
      new Request("http://localhost/api/dashboard?referenceDate=2026-03-02"),
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as DashboardSummary;

    expect(body.fixed_costs.total_monthly_brl_cents).toBe(10000);
    expect(body.upcoming_due_expenses).toHaveLength(1);
    expect(body.upcoming_due_expenses[0]?.days_until_due).toBe(3);
    expect(body.upcoming_due_expenses[0]?.is_urgent).toBe(true);
    expect(body.emergency_fund.months_covered).toBe(3.5);
    expect(body.goals.total_balance_cents).toBe(35000);
    expect(body.income_summary).toEqual({
      monthly_net_income_cents: null,
      fixed_costs_brl_cents: 10000,
      remaining_after_fixed_cents: null,
      planned_contributions_cents: 0,
      free_to_spend_cents: null,
    });
  });

  it("reflete income_summary no GET /api/dashboard após salvar, negativar e limpar renda", async () => {
    await createExpense(
      jsonRequest("http://localhost/api/fixed-expenses", "POST", {
        name: "Aluguel",
        amount_cents: 200000,
        currency: "BRL",
        billing_cycle: "monthly",
        due_day: 5,
      }),
    );

    await putIncome(
      jsonRequest("http://localhost/api/settings/income", "PUT", {
        monthly_net_income_cents: 500000,
      }),
    );

    const positiveRes = await getDashboard(
      new Request("http://localhost/api/dashboard?referenceDate=2026-03-02"),
    );
    expect(positiveRes.status).toBe(200);
    const positiveBody = (await positiveRes.json()) as DashboardSummary;
    expect(positiveBody.income_summary).toEqual({
      monthly_net_income_cents: 500000,
      fixed_costs_brl_cents: 200000,
      remaining_after_fixed_cents: 300000,
      planned_contributions_cents: 0,
      free_to_spend_cents: 300000,
    });

    await putIncome(
      jsonRequest("http://localhost/api/settings/income", "PUT", {
        monthly_net_income_cents: 120000,
      }),
    );

    const negativeRes = await getDashboard(
      new Request("http://localhost/api/dashboard?referenceDate=2026-03-02"),
    );
    expect(negativeRes.status).toBe(200);
    const negativeBody = (await negativeRes.json()) as DashboardSummary;
    expect(negativeBody.income_summary).toEqual({
      monthly_net_income_cents: 120000,
      fixed_costs_brl_cents: 200000,
      remaining_after_fixed_cents: -80000,
      planned_contributions_cents: 0,
      free_to_spend_cents: -80000,
    });

    await putIncome(
      jsonRequest("http://localhost/api/settings/income", "PUT", {
        monthly_net_income_cents: null,
      }),
    );

    const clearedRes = await getDashboard(
      new Request("http://localhost/api/dashboard?referenceDate=2026-03-02"),
    );
    expect(clearedRes.status).toBe(200);
    const clearedBody = (await clearedRes.json()) as DashboardSummary;
    expect(clearedBody.income_summary).toEqual({
      monthly_net_income_cents: null,
      fixed_costs_brl_cents: 200000,
      remaining_after_fixed_cents: null,
      planned_contributions_cents: 0,
      free_to_spend_cents: null,
    });
  });

  it("integra aportes planejados das caixinhas na margem livre e na projeção da reserva", async () => {
    await createExpense(
      jsonRequest("http://localhost/api/fixed-expenses", "POST", {
        name: "Aluguel",
        amount_cents: 200000,
        currency: "BRL",
        billing_cycle: "monthly",
        due_day: 5,
      }),
    );

    await putIncome(
      jsonRequest("http://localhost/api/settings/income", "PUT", {
        monthly_net_income_cents: 500000,
      }),
    );

    const efRes = await createGoal(
      jsonRequest("http://localhost/api/goals", "POST", {
        name: "Reserva de Emergência",
        kind: "emergency_fund",
        target_mode: "months_of_fixed_expenses",
        target_months: 6, // R$ 12.000,00
        monthly_contribution_cents: 100000, // R$ 1.000,00/mês
      }),
    );
    const { item: ef } = (await efRes.json()) as { item: { id: number } };

    await createTransaction(
      jsonRequest(
        `http://localhost/api/goals/${ef.id}/transactions`,
        "POST",
        {
          type: "deposit",
          amount_cents: 500000, // R$ 5.000,00 -> faltam R$ 7.000,00 (7 meses)
          occurred_on: "2026-03-01",
        },
      ),
      { params: Promise.resolve({ id: String(ef.id) }) },
    );

    await createGoal(
      jsonRequest("http://localhost/api/goals", "POST", {
        name: "Viagem",
        kind: "custom",
        target_mode: "fixed_amount",
        target_amount_cents: 300000,
        monthly_contribution_cents: 50000, // R$ 500,00/mês
      }),
    );

    const res = await getDashboard(
      new Request("http://localhost/api/dashboard?referenceDate=2026-03-02"),
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as DashboardSummary;

    expect(body.income_summary).toEqual({
      monthly_net_income_cents: 500000,
      fixed_costs_brl_cents: 200000,
      remaining_after_fixed_cents: 300000,
      planned_contributions_cents: 150000,
      free_to_spend_cents: 150000,
    });
    expect(body.emergency_fund.remaining_to_target_cents).toBe(700000);
    expect(body.emergency_fund.planned_monthly_contribution_cents).toBe(100000);
    expect(body.emergency_fund.estimated_months_to_target).toBe(7);
    expect(body.goals.items[0]?.estimated_months_to_target).toBe(7);
    expect(body.goals.items[1]?.estimated_months_to_target).toBe(6);
  });
});
