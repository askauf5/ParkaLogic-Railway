import { NextRequest, NextResponse } from "next/server";
import { getInvoice, deleteInvoice, markInvoiceStatus } from "@/lib/parkalogic/reports/hotelInvoices";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const invoice = getInvoice(id);
  if (!invoice) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json(invoice);
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { status } = await req.json();
  markInvoiceStatus(id, status);
  return NextResponse.json(getInvoice(id));
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  deleteInvoice(id);
  return NextResponse.json({ ok: true });
}
