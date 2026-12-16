import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { validatePatchGoal } from "@/lib/goals";
import {
  deleteGoal,
  getEnrichedGoalById,
  getGoalById,
  getGoalsOverview,
  updateGoal,
} from "@/lib/goals-repository";
import { parseJsonBody, parsePositiveIntId } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function PATCH(request: Request, context: RouteContext) {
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

  try {
    const db = getDb();
    const existing = getGoalById(id, db);
    if (!existing) {
      return NextResponse.json(
        { error: "Caixinha não encontrada." },
        { status: 404 },
      );
    }

    const validation = validatePatchGoal(parsed.data, existing);
    if (!validation.ok) {
      return NextResponse.json(
        {
          error: "Dados inválidos para atualização da caixinha.",
          details: validation.errors,
        },
        { status: 400 },
      );
    }

    const updated = updateGoal(id, validation.data, db);
    if (!updated) {
      return NextResponse.json(
        { error: "Caixinha não encontrada." },
        { status: 404 },
      );
    }

    const item = getEnrichedGoalById(id, db);
    const overview = getGoalsOverview(db);

    return NextResponse.json(
      {
        item,
        summary: overview.summary,
        monthly_fixed_total_brl_cents: overview.monthly_fixed_total_brl_cents,
      },
      { status: 200 },
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Erro ao atualizar caixinha.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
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
    const deleted = deleteGoal(id, db);
    if (!deleted) {
      return NextResponse.json(
        { error: "Caixinha não encontrada." },
        { status: 404 },
      );
    }

    const overview = getGoalsOverview(db);
    return NextResponse.json(
      {
        deleted: true,
        id,
        summary: overview.summary,
        monthly_fixed_total_brl_cents: overview.monthly_fixed_total_brl_cents,
      },
      { status: 200 },
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Erro ao excluir caixinha.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
