import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import type { HotelInvoice } from "../reports/hotelInvoices";
import type { Hotel } from "../reports/hotelInvoices";
import { fmtUsd } from "../money";

export async function renderHotelInvoicePdf(invoice: HotelInvoice, hotel: Hotel, garageName: string): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([612, 792]); // US Letter
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);

  const margin = 56;
  let y = 792 - margin;
  const darkGray = rgb(0.15, 0.15, 0.18);
  const midGray = rgb(0.4, 0.4, 0.45);
  const lineColor = rgb(0.85, 0.85, 0.87);

  page.drawText("Parkalogic Parking", { x: margin, y, size: 18, font: bold, color: darkGray });
  page.drawText("INVOICE", { x: 612 - margin - 90, y, size: 18, font: bold, color: darkGray });
  y -= 20;
  page.drawText(garageName, { x: margin, y, size: 10, font, color: midGray });
  page.drawText(invoice.invoiceNumber, { x: 612 - margin - 90, y, size: 10, font, color: midGray });
  y -= 36;

  page.drawText("Bill To", { x: margin, y, size: 9, font: bold, color: midGray });
  page.drawText("Invoice Date", { x: 340, y, size: 9, font: bold, color: midGray });
  page.drawText("Due Date", { x: 460, y, size: 9, font: bold, color: midGray });
  y -= 14;
  page.drawText(hotel.hotelName, { x: margin, y, size: 11, font: bold, color: darkGray });
  page.drawText(invoice.createdAt.slice(0, 10), { x: 340, y, size: 10, font, color: darkGray });
  page.drawText(invoice.dueDate ?? "—", { x: 460, y, size: 10, font, color: darkGray });
  y -= 14;
  page.drawText(`Account ${hotel.accountNumber}`, { x: margin, y, size: 10, font, color: midGray });
  y -= 14;
  if (hotel.billingAddress1) {
    page.drawText(hotel.billingAddress1, { x: margin, y, size: 10, font, color: midGray });
    y -= 14;
  }
  page.drawText(`Terms: ${invoice.terms}`, { x: margin, y, size: 10, font, color: midGray });
  y -= 14;
  page.drawText(`Billing period: ${invoice.periodStart} to ${invoice.periodEnd}`, { x: margin, y, size: 10, font, color: midGray });
  y -= 28;

  page.drawLine({ start: { x: margin, y }, end: { x: 612 - margin, y }, thickness: 1, color: lineColor });
  y -= 18;
  page.drawText("Vehicle Class", { x: margin, y, size: 9, font: bold, color: midGray });
  page.drawText("Billable Days", { x: 300, y, size: 9, font: bold, color: midGray });
  page.drawText("Unit Price", { x: 410, y, size: 9, font: bold, color: midGray });
  page.drawText("Amount", { x: 500, y, size: 9, font: bold, color: midGray });
  y -= 8;
  page.drawLine({ start: { x: margin, y }, end: { x: 612 - margin, y }, thickness: 1, color: lineColor });
  y -= 20;

  for (const item of invoice.lineItems) {
    page.drawText(item.vehicleType, { x: margin, y, size: 10, font, color: darkGray });
    page.drawText(String(item.quantity), { x: 300, y, size: 10, font, color: darkGray });
    page.drawText(fmtUsd(item.unitPrice), { x: 410, y, size: 10, font, color: darkGray });
    page.drawText(fmtUsd(item.amount), { x: 500, y, size: 10, font, color: darkGray });
    y -= 20;
  }

  y -= 8;
  page.drawLine({ start: { x: 340, y }, end: { x: 612 - margin, y }, thickness: 1, color: lineColor });
  y -= 20;
  page.drawText("Subtotal", { x: 410, y, size: 10, font, color: midGray });
  page.drawText(fmtUsd(invoice.subtotal), { x: 500, y, size: 10, font, color: darkGray });
  y -= 20;
  page.drawText("Total Due", { x: 410, y, size: 11, font: bold, color: darkGray });
  page.drawText(fmtUsd(invoice.totalDue), { x: 500, y, size: 11, font: bold, color: darkGray });
  y -= 40;

  page.drawText("Amounts shown are tax-inclusive where applicable.", { x: margin, y, size: 8, font, color: midGray });
  y -= 12;
  page.drawText(`Status: ${invoice.status.toUpperCase()}`, { x: margin, y, size: 8, font, color: midGray });

  return doc.save();
}
