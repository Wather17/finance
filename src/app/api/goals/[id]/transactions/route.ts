import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { validateCreateGoalTransaction } from "@/lib/goals";
import {
  createGoalTransaction,
  getEnrichedGoalById,
  getGoalById,
  getGoalsOverview,
  listGoalTransactions,
} from "@/lib/goals-repository";
import { parseJsonBody, parsePositiveIntId } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(_request: Request, context: RouteContext) {
  const { id: rawId } = await context.params;
  const id = parsePositiveIntId(rawId);
  if (id === null) {
    return NextResponse.json(
      { error: "ID da caixinha inválido." },
      { status: 400 },
    );
  }

  try {
    const db = getDb();
    const goal = getEnrichedGoalById(id, db);
    if (!goal) {
      return NextResponse.json(
        { error: "Caixinha não encontrada." },
        { status: 404 },
      );
    }

    const items = listGoalTransactions(id, db);
    return NextResponse.json({ goal, items }, { status: 200 });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Erro ao carregar extrato.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: Request, context: RouteContext) {
  const { id: rawId } = await context.params;
  const id = parsePositiveIntId(rawId);
  if (id === null) {
    return NextResponse.json(
      { error: "ID da caixinha inválido." },
      { status: 400 },
    );
  }

  const parsed = await parseJsonBody(request);
  if (!parsed.ok) {
    return parsed.response;
  }

  const validation = validateCreateGoalTransaction(parsed.data);
  if (!validation.ok) {
    return NextResponse.json(
      {
        error: "Dados inválidos para movimentação da caixinha.",
        details: validation.errors,
      },
      { status: 400 },
    );
  }

  try {
    const db = getDb();
    const existing = getGoalById(id, db);
    if (!existing) {
      return NextResponse.json(
        { error: "Caixinha não encontrada." },
        { status: 404 },
      );
    }

    const result = createGoalTransaction(id, validation.data, db);
    if (!result.ok) {
      if (result.reason === "goal_not_found") {
        return NextResponse.json(
          { error: "Caixinha não encontrada." },
          { status: 404 },
        );
      }
      return NextResponse.json(
        {
          error: "Saldo insuficiente na caixinha.",
          current_balance_cents: result.current_balance_cents,
        },
        { status: 400 },
      );
    }

    const goal = getEnrichedGoalById(id, db);
    const overview = getGoalsOverview(db);

    return NextResponse.json(
      {
        transaction: result.transaction,
        goal,
        summary: overview.summary,
      },
      { status: 201 },
    );
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Erro ao registrar movimentação.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
