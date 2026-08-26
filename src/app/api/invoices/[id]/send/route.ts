import { NextRequest, NextResponse } from "next/server";
import { sendInvoice } from "@/lib/parkalogic/reports/hotelInvoices";

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { recipients } = await req.json();
  const invoice = sendInvoice(id, recipients);
  return NextResponse.json(invoice);
}
