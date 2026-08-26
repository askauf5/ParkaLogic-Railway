import { NextRequest, NextResponse } from "next/server";
import { getOccupancyReport, pivotOccupancy } from "@/lib/parkalogic/reports/occupancy";

export async function GET(req: NextRequest) {
  const garageId = req.nextUrl.searchParams.get("garageId")!;
  const month = req.nextUrl.searchParams.get("month")!;
  const slots = getOccupancyReport(garageId, month);
  return NextResponse.json(pivotOccupancy(slots));
}
