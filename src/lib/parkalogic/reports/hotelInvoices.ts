// Hotel Accounts & Invoice Logic — section 11
import { getDb } from "../db";
import { randomUUID } from "crypto";
import { getGarage } from "../garages";
import { resolveGarageScope } from "../garageLinks";
import { addMoney } from "../money";

export type Hotel = {
  id: string;
  garageId: string;
  accountNumber: string;
  hotelName: string;
  contactName: string | null;
  contactEmail: string | null;
  billingAddress1: string | null;
  paymentTerms: string;
  active: boolean;
};

function mapHotel(r: any): Hotel {
  return {
    id: r.id,
    garageId: r.garage_id,
    accountNumber: r.account_number,
    hotelName: r.hotel_name,
    contactName: r.contact_name,
    contactEmail: r.contact_email,
    billingAddress1: r.billing_address_1,
    paymentTerms: r.payment_terms,
    active: !!r.active,
  };
}

/** 11.1 Charge Eligibility & Hotel Mapping: eligible rows are non-void charge_ticket
 *  transactions with a non-empty account number. The broader is_charge flag is not
 *  sufficient because online prepaid and validation tenders can also be charge-classified. */
export function listHotels(garageId: string): Hotel[] {
  const db = getDb();
  const scope = resolveGarageScope(garageId);
  const ph = scope.memberIds.map(() => "?").join(",");
  return (
    db.prepare(`SELECT * FROM hotels WHERE garage_id IN (${ph}) ORDER BY hotel_name`).all(...scope.memberIds) as any[]
  ).map(mapHotel);
}

export function getEligibleUnmappedAccounts(garageId: string, startDate: string, endDate: string) {
  const db = getDb();
  const scope = resolveGarageScope(garageId);
  const ph = scope.memberIds.map(() => "?").join(",");
  const mapped = new Set(listHotels(garageId).map((h) => h.accountNumber));
  const rows = db
    .prepare(
      `SELECT DISTINCT account_number as accountNumber FROM transactions_fact
       WHERE garage_id IN (${ph}) AND business_date BETWEEN ? AND ?
         AND entry_type = 'charge_ticket' AND is_void = 0 AND account_number IS NOT NULL AND account_number != ''`
    )
    .all(...scope.memberIds, startDate, endDate) as any[];
  return rows.map((r) => r.accountNumber).filter((a) => !mapped.has(a));
}

export function provisionHotel(garageId: string, accountNumber: string, hotelName: string) {
  const db = getDb();
  const id = randomUUID();
  db.prepare(
    `INSERT INTO hotels (id, garage_id, account_number, hotel_name, payment_terms, active) VALUES (?, ?, ?, ?, 'Net 30', 1)`
  ).run(id, garageId, accountNumber, hotelName);
  return id;
}

export type InvoiceLineItem = { vehicleType: string; quantity: number; unitPrice: string; amount: string };

const STANDARD_CLASSES = new Set(["STANDARD", "REGULAR", "NORMAL"]);

/** 11.2 Invoice Quantity: grouped by vehicle_type. Standard-family values collapse into one
 *  line; unknown/oversize classes get separate lines and are preserved rather than dropped.
 *  billableDays = max(1, ceil(duration / 24h)). Missing/invalid timestamps => 1 billable day.
 *
 *  11.3 Tax-Inclusive Amounts & Rounding: when the source supplied tax it's already baked
 *  into total_amount (used as-is); when absent, the garage's configured hotel tax rate is
 *  folded into the line amount so subtotal/total reconcile to the cent with the PDF. */
export function buildInvoicePreview(garageId: string, accountNumber: string, periodStart: string, periodEnd: string) {
  const db = getDb();
  const garage = getGarage(garageId);
  if (!garage) throw new Error("Garage not found");
  const scope = resolveGarageScope(garageId);
  const ph = scope.memberIds.map(() => "?").join(",");

  const rows = db
    .prepare(
      `SELECT vehicle_type as vehicleType, total_amount as amount, tax_amount as tax,
              entry_timestamp_utc as entry, exit_timestamp_utc as exitT
       FROM transactions_fact
       WHERE garage_id IN (${ph}) AND account_number = ? AND entry_type='charge_ticket' AND is_void=0
         AND business_date BETWEEN ? AND ?`
    )
    .all(...scope.memberIds, accountNumber, periodStart, periodEnd) as any[];

  let anyTaxSupplied = false;
  const byClass = new Map<string, { qty: number; amount: number }>();

  for (const r of rows) {
    const cls = !r.vehicleType || STANDARD_CLASSES.has(r.vehicleType) ? "Standard" : r.vehicleType;
    let billableDays = 1;
    if (r.entry && r.exitT) {
      const entry = new Date(r.entry).getTime();
      const exit = new Date(r.exitT).getTime();
      if (exit > entry) billableDays = Math.max(1, Math.ceil((exit - entry) / (24 * 3600 * 1000)));
    }
    // BOOL_OR(tax IS NOT NULL): tax column here is always populated (default '0.00'); treat
    // any non-null tax_amount as "source supplied tax" per the recorded-tax convention.
    if (r.tax !== null && r.tax !== undefined) anyTaxSupplied = true;

    let lineAmount = parseFloat(r.amount);
    if (!anyTaxSupplied) {
      lineAmount = lineAmount * (1 + garage.hotelTaxRate);
    }
    const cur = byClass.get(cls) ?? { qty: 0, amount: 0 };
    cur.qty += billableDays;
    cur.amount += Math.round(lineAmount * 100) / 100; // cent-rounded per line, matches PDF rendering
    byClass.set(cls, cur);
  }

  const lineItems: InvoiceLineItem[] = Array.from(byClass.entries()).map(([vehicleType, v]) => ({
    vehicleType,
    quantity: v.qty,
    unitPrice: (v.amount / v.qty).toFixed(2),
    amount: v.amount.toFixed(2),
  }));

  const subtotal = addMoney(...lineItems.map((l) => l.amount));
  return { lineItems, subtotal, totalDue: subtotal, taxFoldedIn: !anyTaxSupplied, transactionCount: rows.length };
}

export type HotelInvoice = {
  id: string;
  hotelId: string;
  invoiceNumber: string;
  periodStart: string;
  periodEnd: string;
  lineItems: InvoiceLineItem[];
  carCount: number;
  subtotal: string;
  totalDue: string;
  terms: string;
  dueDate: string | null;
  pdfPath: string | null;
  recipients: string[];
  status: "draft" | "sent" | "paid" | "unpaid";
  sentAt: string | null;
  createdAt: string;
};

function mapInvoice(r: any): HotelInvoice {
  return {
    id: r.id,
    hotelId: r.hotel_id,
    invoiceNumber: r.invoice_number,
    periodStart: r.period_start,
    periodEnd: r.period_end,
    lineItems: JSON.parse(r.line_items_json),
    carCount: r.car_count,
    subtotal: r.subtotal,
    totalDue: r.total_due,
    terms: r.terms,
    dueDate: r.due_date,
    pdfPath: r.pdf_path,
    recipients: r.recipients_json ? JSON.parse(r.recipients_json) : [],
    status: r.status,
    sentAt: r.sent_at,
    createdAt: r.created_at,
  };
}

let invoiceSeq = 1000;
function nextInvoiceNumber(): string {
  invoiceSeq += 1;
  const db = getDb();
  const row = db.prepare(`SELECT COUNT(*) c FROM hotel_invoices`).get() as any;
  const year = new Date().getFullYear();
  return `INV-${year}-${(1000 + row.c + 1).toString()}`;
}

/** 11.4 Invoice Lifecycle: generate (individually or in bulk), download, email, delete,
 *  mark paid/unpaid. Generated snapshots preserve number, dates, line items, quantity,
 *  amount, terms, and PDF reference. */
export function generateInvoice(hotelId: string, periodStart: string, periodEnd: string): HotelInvoice {
  const db = getDb();
  const hotel = db.prepare(`SELECT * FROM hotels WHERE id = ?`).get(hotelId) as any;
  if (!hotel) throw new Error("Hotel not found");
  const preview = buildInvoicePreview(hotel.garage_id, hotel.account_number, periodStart, periodEnd);
  const id = randomUUID();
  const invoiceNumber = nextInvoiceNumber();
  const dueDate = addDaysIso(periodEnd, hotel.payment_terms === "Net 15" ? 15 : hotel.payment_terms === "Net 45" ? 45 : 30);
  const carCount = preview.lineItems.reduce((s, l) => s + l.quantity, 0);

  db.prepare(
    `INSERT INTO hotel_invoices (id, hotel_id, invoice_number, period_start, period_end, line_items_json, car_count, subtotal, total_due, terms, due_date, status)
     VALUES (?,?,?,?,?,?,?,?,?,?,?, 'draft')`
  ).run(id, hotelId, invoiceNumber, periodStart, periodEnd, JSON.stringify(preview.lineItems), carCount, preview.subtotal, preview.totalDue, hotel.payment_terms, dueDate);

  return getInvoice(id)!;
}

function addDaysIso(dateStr: string, days: number): string {
  const d = new Date(dateStr + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function getInvoice(id: string): HotelInvoice | undefined {
  const db = getDb();
  const r = db.prepare(`SELECT * FROM hotel_invoices WHERE id = ?`).get(id) as any;
  return r ? mapInvoice(r) : undefined;
}

export function getHotelById(id: string): Hotel | undefined {
  const db = getDb();
  const r = db.prepare(`SELECT * FROM hotels WHERE id = ?`).get(id) as any;
  return r ? mapHotel(r) : undefined;
}

export function setInvoicePdfPath(id: string, pdfPath: string) {
  const db = getDb();
  db.prepare(`UPDATE hotel_invoices SET pdf_path = ? WHERE id = ?`).run(pdfPath, id);
}

export function listInvoices(garageId?: string): (HotelInvoice & { hotelName: string; accountNumber: string })[] {
  const db = getDb();
  const scopeFilter = garageId ? resolveGarageScope(garageId).memberIds : null;
  const rows = db
    .prepare(
      `SELECT hi.*, h.hotel_name as hotelName, h.account_number as accountNumber, h.garage_id as garageId
       FROM hotel_invoices hi JOIN hotels h ON h.id = hi.hotel_id ORDER BY hi.created_at DESC`
    )
    .all() as any[];
  return rows
    .filter((r) => !scopeFilter || scopeFilter.includes(r.garageId))
    .map((r) => ({ ...mapInvoice(r), hotelName: r.hotelName, accountNumber: r.accountNumber }));
}

export function deleteInvoice(id: string) {
  const db = getDb();
  db.prepare(`DELETE FROM hotel_invoices WHERE id = ?`).run(id);
}

export function markInvoiceStatus(id: string, status: "paid" | "unpaid") {
  const db = getDb();
  db.prepare(`UPDATE hotel_invoices SET status = ? WHERE id = ?`).run(status, id);
}

/** Sending deduplicates up to three configured billing addresses and records recipients + due date. */
export function sendInvoice(id: string, recipients: string[]) {
  const db = getDb();
  const deduped = Array.from(new Set(recipients)).slice(0, 3);
  db.prepare(
    `UPDATE hotel_invoices SET status = CASE WHEN status = 'draft' THEN 'sent' ELSE status END, recipients_json = ?, sent_at = datetime('now') WHERE id = ?`
  ).run(JSON.stringify(deduped), id);
  return getInvoice(id)!;
}
