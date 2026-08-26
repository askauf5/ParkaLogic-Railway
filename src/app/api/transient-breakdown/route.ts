import { NextRequest, NextResponse } from "next/server";
import { getRateDurationSummary, getDailyRateGrid, getWeekdayAverages, getHourlyRollups } from "@/lib/parkalogic/reports/transientBreakdown";

export async function GET(req: NextRequest) {
  const garageId = req.nextUrl.searchParams.get("garageId")!;
  const month = req.nextUrl.searchParams.get("month")!;
  const rateSummary = getRateDurationSummary(garageId, month);
  const { rateLabels, grid } = getDailyRateGrid(garageId, month);
  const weekday = getWeekdayAverages(garageId, month);
  const hourly = getHourlyRollups(garageId, month);
  return NextResponse.json({ rateSummary, rateLabels, grid, weekday, hourly });
}
