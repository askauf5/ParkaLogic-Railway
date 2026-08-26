import { NextRequest, NextResponse } from "next/server";
import { getMonthExpenses, upsertDailyExpense, aggregateMonthlyExpenses } from "@/lib/parkalogic/expenses";

export async function GET(req: NextRequest) {
  const garageId = req.nextUrl.searchParams.get("garageId")!;
  const start = req.nextUrl.searchParams.get("start")!;
  const end = req.nextUrl.searchParams.get("end")!;
  const rows = getMonthExpenses(garageId, start, end);
  const agg = aggregateMonthlyExpenses(garageId, start, end);
  return NextResponse.json({ rows, agg });
}

export async function POST(req: NextRequest) {
  const body = await req.json();
  upsertDailyExpense(body);
  return NextResponse.json({ ok: true });
}
