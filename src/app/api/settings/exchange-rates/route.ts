import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import {
  getExchangeRates,
  updateExchangeRates,
  validateExchangeRatesPayload,
} from "@/lib/exchange-rates";
import { parseJsonBody } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const db = getDb();
    const rates = getExchangeRates(db);
    return NextResponse.json(rates, { status: 200 });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Erro ao consultar taxas de câmbio.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PUT(request: Request) {
  const parsed = await parseJsonBody(request);
  if (!parsed.ok) {
    return parsed.response;
  }

  const validation = validateExchangeRatesPayload(parsed.data);
  if (!validation.ok) {
    return NextResponse.json(
      {
        error: "Taxas de câmbio inválidas.",
        details: validation.errors,
      },
      { status: 400 },
    );
  }

  try {
    const db = getDb();
    const updated = updateExchangeRates(validation.data, db);
    return NextResponse.json(updated, { status: 200 });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Erro ao salvar taxas de câmbio.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
