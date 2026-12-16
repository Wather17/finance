import { NextResponse } from "next/server";
import { getDashboardSummary } from "@/lib/dashboard-repository";
import { getDb } from "@/lib/db";
import { isValidCivilDate } from "@/lib/expenses";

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
    const summary = getDashboardSummary(db, referenceDateParam ?? undefined);
    return NextResponse.json(summary, { status: 200 });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Erro ao carregar painel.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
