import { NextRequest, NextResponse } from "next/server";
import { getCcBreakdown } from "@/lib/parkalogic/reports/depositRecap";

export async function GET(req: NextRequest) {
  const garageId = req.nextUrl.searchParams.get("garageId")!;
  const month = req.nextUrl.searchParams.get("month")!;
  return NextResponse.json(getCcBreakdown(garageId, month));
}
