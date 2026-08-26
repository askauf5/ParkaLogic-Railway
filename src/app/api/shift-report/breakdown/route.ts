import { NextRequest, NextResponse } from "next/server";
import { getRatePaymentBreakdown } from "@/lib/parkalogic/reports/shiftReport";

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const garageId = sp.get("garageId")!;
  const start = sp.get("start")!;
  const end = sp.get("end")!;
  return NextResponse.json(getRatePaymentBreakdown(garageId, start, end));
}
