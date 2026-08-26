import { NextRequest, NextResponse } from "next/server";
import { bulkSetMonthExpenses } from "@/lib/parkalogic/expenses";

export async function POST(req: NextRequest) {
  const { garageId, monthStart, monthEnd, ...values } = await req.json();
  const count = bulkSetMonthExpenses(garageId, monthStart, monthEnd, values);
  return NextResponse.json({ ok: true, daysUpdated: count });
}
