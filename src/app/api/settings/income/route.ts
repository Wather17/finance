import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { parseJsonBody } from "@/lib/http";
import {
  getMonthlyNetIncome,
  updateMonthlyNetIncome,
  validateIncomePayload,
} from "@/lib/income";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const db = getDb();
    const result = getMonthlyNetIncome(db);
    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Erro ao consultar renda líquida mensal.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PUT(request: Request) {
  const parsed = await parseJsonBody(request);
  if (!parsed.ok) {
    return parsed.response;
  }

  const validation = validateIncomePayload(parsed.data);
  if (!validation.ok) {
    return NextResponse.json(
      {
        error: "Renda líquida mensal inválida.",
        details: validation.errors,
      },
      { status: 400 },
    );
  }

  try {
    const db = getDb();
    const updated = updateMonthlyNetIncome(
      validation.data.monthly_net_income_cents,
      db,
    );
    return NextResponse.json(updated, { status: 200 });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Erro ao salvar renda líquida mensal.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
