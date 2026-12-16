import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { validateCreateGoal } from "@/lib/goals";
import {
  createGoal,
  getEnrichedGoalById,
  getGoalsOverview,
} from "@/lib/goals-repository";
import { parseJsonBody } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const db = getDb();
    const overview = getGoalsOverview(db);
    return NextResponse.json(overview, { status: 200 });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Erro ao carregar caixinhas.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const parsed = await parseJsonBody(request);
  if (!parsed.ok) {
    return parsed.response;
  }

  const validation = validateCreateGoal(parsed.data);
  if (!validation.ok) {
    return NextResponse.json(
      {
        error: "Dados inválidos para criação da caixinha.",
        details: validation.errors,
      },
      { status: 400 },
    );
  }

  try {
    const db = getDb();
    const created = createGoal(validation.data, db);
    const item = getEnrichedGoalById(created.id, db);
    const overview = getGoalsOverview(db);

    return NextResponse.json(
      {
        item,
        summary: overview.summary,
        monthly_fixed_total_brl_cents: overview.monthly_fixed_total_brl_cents,
      },
      { status: 201 },
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Erro ao criar caixinha.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
