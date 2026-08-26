import { NextRequest, NextResponse } from "next/server";
import { listInvoices, generateInvoice } from "@/lib/parkalogic/reports/hotelInvoices";
import { getDb } from "@/lib/parkalogic/db";

export async function GET(req: NextRequest) {
  const garageId = req.nextUrl.searchParams.get("garageId") ?? undefined;
  return NextResponse.json(listInvoices(garageId));
}

export async function POST(req: NextRequest) {
  const body = await req.json();
  // Bulk mode: { hotelIds: string[], periodStart, periodEnd }
  if (Array.isArray(body.hotelIds)) {
    const created = body.hotelIds.map((hid: string) => generateInvoice(hid, body.periodStart, body.periodEnd));
    return NextResponse.json(created);
  }
  const invoice = generateInvoice(body.hotelId, body.periodStart, body.periodEnd);
  return NextResponse.json(invoice);
}
