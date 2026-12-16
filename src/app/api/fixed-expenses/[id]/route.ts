import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import {
  enrichFixedExpense,
  validatePatchFixedExpense,
} from "@/lib/expenses";
import {
  deleteFixedExpense,
  getFixedExpenseById,
  getFixedExpensesOverview,
  updateFixedExpense,
} from "@/lib/expenses-repository";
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
      { error: "ID da despesa inválido." },
      { status: 400 },
    );
  }

  const parsed = await parseJsonBody(request);
  if (!parsed.ok) {
    return parsed.response;
  }

  try {
    const db = getDb();
    const existing = getFixedExpenseById(id, db);
    if (!existing) {
      return NextResponse.json(
        { error: "Despesa fixa não encontrada." },
        { status: 404 },
      );
    }

    const validation = validatePatchFixedExpense(parsed.data, existing);
    if (!validation.ok) {
      return NextResponse.json(
        {
          error: "Dados inválidos para atualização da despesa fixa.",
          details: validation.errors,
        },
        { status: 400 },
      );
    }

    const updated = updateFixedExpense(id, validation.data, db);
    if (!updated) {
      return NextResponse.json(
        { error: "Despesa fixa não encontrada." },
        { status: 404 },
      );
    }

    const overview = getFixedExpensesOverview(db);
    const item = enrichFixedExpense(updated, overview.exchange_rates);

    return NextResponse.json(
      {
        item,
        summary: overview.summary,
        exchange_rates: overview.exchange_rates,
      },
      { status: 200 },
    );
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Erro ao atualizar despesa fixa.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  const { id: rawId } = await context.params;
  const id = parsePositiveIntId(rawId);
  if (id === null) {
    return NextResponse.json(
      { error: "ID da despesa inválido." },
      { status: 400 },
    );
  }

  try {
    const db = getDb();
    const deleted = deleteFixedExpense(id, db);
    if (!deleted) {
      return NextResponse.json(
        { error: "Despesa fixa não encontrada." },
        { status: 404 },
      );
    }

    const overview = getFixedExpensesOverview(db);
    return NextResponse.json(
      {
        deleted: true,
        id,
        summary: overview.summary,
        exchange_rates: overview.exchange_rates,
      },
      { status: 200 },
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Erro ao excluir despesa fixa.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
