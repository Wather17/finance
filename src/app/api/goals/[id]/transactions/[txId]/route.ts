import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import {
  deleteGoalTransaction,
  getEnrichedGoalById,
  getGoalsOverview,
} from "@/lib/goals-repository";
import { parsePositiveIntId } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface RouteContext {
  params: Promise<{ id: string; txId: string }>;
}

export async function DELETE(_request: Request, context: RouteContext) {
  const { id: rawId, txId: rawTxId } = await context.params;
  const id = parsePositiveIntId(rawId);
  const txId = parsePositiveIntId(rawTxId);

  if (id === null || txId === null) {
    return NextResponse.json(
      { error: "ID da caixinha ou lançamento inválido." },
      { status: 400 },
    );
  }

  try {
    const db = getDb();
    const result = deleteGoalTransaction(id, txId, db);

    if (!result.ok) {
      if (result.reason === "negative_balance_after_delete") {
        return NextResponse.json(
          {
            error:
              "Não é possível excluir este aporte porque um resgate posterior depende desse saldo.",
            current_balance_cents: result.current_balance_cents,
          },
          { status: 400 },
        );
      }
      if (result.reason === "goal_not_found") {
        return NextResponse.json(
          { error: "Caixinha não encontrada." },
          { status: 404 },
        );
      }
      return NextResponse.json(
        { error: "Lançamento não encontrado." },
        { status: 404 },
      );
    }

    const goal = getEnrichedGoalById(id, db);
    const overview = getGoalsOverview(db);

    return NextResponse.json(
      {
        deleted: true,
        id: txId,
        goal,
        summary: overview.summary,
      },
      { status: 200 },
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Erro ao remover lançamento.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
