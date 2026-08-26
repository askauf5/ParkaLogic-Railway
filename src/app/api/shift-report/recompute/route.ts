import { NextRequest, NextResponse } from "next/server";
import { recomputeShiftReport } from "@/lib/parkalogic/reports/shiftReport";

export async function POST(req: NextRequest) {
  const { garageId, businessDate } = await req.json();
  recomputeShiftReport(garageId, businessDate);
  return NextResponse.json({ ok: true });
}
