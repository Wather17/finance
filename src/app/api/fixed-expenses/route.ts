import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import {
  enrichFixedExpense,
  isValidCivilDate,
  validateCreateFixedExpense,
} from "@/lib/expenses";
import {
  createFixedExpense,
  getFixedExpensesOverview,
} from "@/lib/expenses-repository";
import { parseJsonBody } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const referenceDateParam = searchParams.get("referenceDate");

    if (referenceDateParam !== null && !isValidCivilDate(referenceDateParam)) {
      return NextResponse.json(
        {
          error: "Parâmetro inválido.",
          details: { referenceDate: "Use o formato YYYY-MM-DD." },
        },
        { status: 400 },
      );
    }

    const db = getDb();
    const overview = getFixedExpensesOverview(
      db,
      referenceDateParam ?? undefined,
    );
    return NextResponse.json(overview, { status: 200 });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Erro ao carregar despesas.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const parsed = await parseJsonBody(request);
  if (!parsed.ok) {
    return parsed.response;
  }

  const validation = validateCreateFixedExpense(parsed.data);
  if (!validation.ok) {
    return NextResponse.json(
      {
        error: "Dados inválidos para criação da despesa fixa.",
        details: validation.errors,
      },
      { status: 400 },
    );
  }

  try {
    const db = getDb();
    const created = createFixedExpense(validation.data, db);
    const overview = getFixedExpensesOverview(db);
    const item = enrichFixedExpense(created, overview.exchange_rates);

    return NextResponse.json(
      {
        item,
        summary: overview.summary,
        exchange_rates: overview.exchange_rates,
      },
      { status: 201 },
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Erro ao criar despesa fixa.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
