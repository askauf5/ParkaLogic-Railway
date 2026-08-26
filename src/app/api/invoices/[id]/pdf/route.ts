import { NextRequest, NextResponse } from "next/server";
import { getInvoice, getHotelById, setInvoicePdfPath } from "@/lib/parkalogic/reports/hotelInvoices";
import { getGarage } from "@/lib/parkalogic/garages";
import { renderHotelInvoicePdf } from "@/lib/parkalogic/pdf/hotelInvoicePdf";
import { storeBlob, readBlob } from "@/lib/parkalogic/blobStorage";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const invoice = getInvoice(id);
  if (!invoice) return NextResponse.json({ error: "Not found" }, { status: 404 });

  // The authenticated PDF GET path reads existing bytes and does not regenerate
  // or mutate invoice records — generate once here only if no PDF exists yet.
  let bytes: Buffer | null = invoice.pdfPath ? readBlob(invoice.pdfPath) : null;
  if (!bytes) {
    const hotel = getHotelById(invoice.hotelId)!;
    const garage = getGarage(hotel.garageId)!;
    const pdfBytes = await renderHotelInvoicePdf(invoice, hotel, garage.displayName);
    const pdfPath = storeBlob(`${invoice.invoiceNumber}.pdf`, pdfBytes);
    setInvoicePdfPath(id, pdfPath);
    bytes = Buffer.from(pdfBytes);
  }

  return new NextResponse(new Uint8Array(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${invoice.invoiceNumber}.pdf"`,
    },
  });
}
