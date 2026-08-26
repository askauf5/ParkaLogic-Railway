import { NextRequest, NextResponse } from "next/server";
import { getExtendedSummary } from "@/lib/parkalogic/reports/extendedSummary";

export async function GET(req: NextRequest) {
  const garageId = req.nextUrl.searchParams.get("garageId")!;
  const month = req.nextUrl.searchParams.get("month")!;
  return NextResponse.json(getExtendedSummary(garageId, month));
}
