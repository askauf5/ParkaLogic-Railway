import { NextRequest, NextResponse } from "next/server";
import { getDepositRecap } from "@/lib/parkalogic/reports/depositRecap";

export async function GET(req: NextRequest) {
  const garageId = req.nextUrl.searchParams.get("garageId")!;
  const month = req.nextUrl.searchParams.get("month")!;
  return NextResponse.json(getDepositRecap(garageId, month));
}
