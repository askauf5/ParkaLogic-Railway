import { NextRequest, NextResponse } from "next/server";
import { buildInvoicePreview } from "@/lib/parkalogic/reports/hotelInvoices";

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const garageId = sp.get("garageId")!;
  const accountNumber = sp.get("accountNumber")!;
  const start = sp.get("start")!;
  const end = sp.get("end")!;
  return NextResponse.json(buildInvoicePreview(garageId, accountNumber, start, end));
}
