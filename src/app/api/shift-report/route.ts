import { NextRequest, NextResponse } from "next/server";
import { getShiftReport, getGrandTotals } from "@/lib/parkalogic/reports/shiftReport";

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const startDate = sp.get("start")!;
  const endDate = sp.get("end")!;
  const garageIdsParam = sp.get("garageIds");
  const garageIds = garageIdsParam ? garageIdsParam.split(",").filter(Boolean) : undefined;
  const rows = getShiftReport({ garageIds, startDate, endDate });
  const totals = getGrandTotals(rows);
  return NextResponse.json({ rows, totals });
}
