import { NextRequest, NextResponse } from "next/server";
import { getMonthlySummary } from "@/lib/parkalogic/reports/monthlySummary";

export async function GET(req: NextRequest) {
  const garageId = req.nextUrl.searchParams.get("garageId")!;
  const month = req.nextUrl.searchParams.get("month")!;
  return NextResponse.json(getMonthlySummary(garageId, month));
}
