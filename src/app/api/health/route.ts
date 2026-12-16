import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const db = getDb();
    const row = db.prepare("SELECT 1 AS ok").get() as
      | { ok: number }
      | undefined;

    if (row?.ok !== 1) {
      return NextResponse.json(
        { status: "error", db: "disconnected" },
        { status: 500 },
      );
    }

    return NextResponse.json({ status: "ok", db: "connected" }, { status: 200 });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Erro desconhecido no banco";
    return NextResponse.json(
      { status: "error", db: "disconnected", message },
      { status: 500 },
    );
  }
}
