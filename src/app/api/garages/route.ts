import { NextRequest, NextResponse } from "next/server";
import { listGarages, getBudgetConfig, upsertBudgetConfig, updateFacilityConfig } from "@/lib/parkalogic/garages";

export async function GET() {
  return NextResponse.json(listGarages());
}

export async function PATCH(req: NextRequest) {
  const body = await req.json();
  const { id, ...cfg } = body;
  updateFacilityConfig(id, cfg);
  return NextResponse.json({ ok: true });
}
