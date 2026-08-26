import { NextRequest, NextResponse } from "next/server";
import { getBudgetConfig, upsertBudgetConfig } from "@/lib/parkalogic/garages";

export async function GET(req: NextRequest) {
  const garageId = req.nextUrl.searchParams.get("garageId")!;
  const month = req.nextUrl.searchParams.get("month")!;
  const cfg = getBudgetConfig(garageId, month);
  return NextResponse.json(cfg ?? null);
}

export async function PUT(req: NextRequest) {
  const body = await req.json();
  upsertBudgetConfig(body);
  return NextResponse.json({ ok: true });
}
