"use client";
import { useEffect, useMemo, useState } from "react";
import { useApp } from "@/lib/context/AppContext";

function fmt(v: string) {
  return parseFloat(v).toLocaleString("en-US", { style: "currency", currency: "USD" });
}
function monthBounds(month: string) {
  const [y, m] = month.split("-").map(Number);
  const start = `${month}-01`;
  const lastDay = new Date(y, m, 0).getDate();
  const end = `${month}-${String(lastDay).padStart(2, "0")}`;
  return { start, end };
}

export default function HotelsPage() {
  const { garageId, month } = useApp();
  const bounds = useMemo(() => monthBounds(month), [month]);
  const [hotels, setHotels] = useState<any[]>([]);
  const [unmapped, setUnmapped] = useState<string[]>([]);
  const [invoices, setInvoices] = useState<any[]>([]);
  const [newHotel, setNewHotel] = useState({ accountNumber: "", hotelName: "" });
  const [preview, setPreview] = useState<Record<string, any>>({});

  function load() {
    if (!garageId) return;
    fetch(`/api/hotels?garageId=${garageId}&start=${bounds.start}&end=${bounds.end}`)
      .then((r) => r.json())
      .then((data) => {
        setHotels(data.hotels);
        setUnmapped(data.unmapped);
      });
    fetch(`/api/invoices?garageId=${garageId}`).then((r) => r.json()).then(setInvoices);
  }

  useEffect(load, [garageId, month]);

  useEffect(() => {
    hotels.forEach((h) => {
      fetch(`/api/hotels/preview?garageId=${garageId}&accountNumber=${h.accountNumber}&start=${bounds.start}&end=${bounds.end}`)
        .then((r) => r.json())
        .then((p) => setPreview((prev) => ({ ...prev, [h.id]: p })));
    });
  }, [hotels, bounds.start, bounds.end]);

  async function provision(accountNumber: string) {
    const hotelName = prompt(`Hotel name for account ${accountNumber}?`, accountNumber);
    if (!hotelName) return;
    await fetch("/api/hotels", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ garageId, accountNumber, hotelName }) });
    load();
  }

  async function generate(hotelId: string) {
    await fetch("/api/invoices", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ hotelId, periodStart: bounds.start, periodEnd: bounds.end }),
    });
    load();
  }

  async function generateBulk() {
    const hotelIds = hotels.map((h) => h.id);
    await fetch("/api/invoices", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ hotelIds, periodStart: bounds.start, periodEnd: bounds.end }),
    });
    load();
  }

  async function setStatus(id: string, status: "paid" | "unpaid") {
    await fetch(`/api/invoices/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status }) });
    load();
  }

  async function sendInvoice(id: string, hotelId: string) {
    const hotel = hotels.find((h) => h.id === hotelId);
    const recipients = hotel?.contactEmail ? [hotel.contactEmail] : ["ap@example.com"];
    await fetch(`/api/invoices/${id}/send`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ recipients }) });
    load();
  }

  async function removeInvoice(id: string) {
    if (!confirm("Delete this invoice?")) return;
    await fetch(`/api/invoices/${id}`, { method: "DELETE" });
    load();
  }

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Hotel Accounts &amp; Invoices</h1>
          <p className="text-sm text-zinc-500">Charge-account billing for hotels, keyed by account number on non-void charge tickets.</p>
        </div>
        {hotels.length > 0 && (
          <button onClick={generateBulk} className="text-sm px-4 py-1.5 rounded bg-zinc-900 text-white hover:bg-zinc-700">
            Generate All Invoices for {month}
          </button>
        )}
      </div>

      {unmapped.length > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-lg p-4">
          <h2 className="text-sm font-semibold text-amber-800 mb-2">Unmapped charge accounts found in this period</h2>
          <div className="flex flex-wrap gap-2">
            {unmapped.map((a) => (
              <button key={a} onClick={() => provision(a)} className="text-xs px-2 py-1 rounded border border-amber-300 bg-white hover:bg-amber-100">
                Provision {a}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {hotels.map((h) => {
          const p = preview[h.id];
          return (
            <div key={h.id} className="bg-white rounded-lg border border-zinc-200 p-4">
              <div className="flex justify-between items-start">
                <div>
                  <div className="font-semibold text-zinc-800">{h.hotelName}</div>
                  <div className="text-xs text-zinc-400">Account {h.accountNumber} · {h.paymentTerms}</div>
                </div>
                <button onClick={() => generate(h.id)} className="text-xs px-3 py-1.5 rounded bg-zinc-100 hover:bg-zinc-200 text-zinc-700">
                  Generate Invoice
                </button>
              </div>
              {p && (
                <div className="mt-3 text-sm">
                  <div className="text-zinc-500 text-xs mb-1">{p.transactionCount} charge transactions this period {p.taxFoldedIn ? "(tax folded in from garage rate)" : "(source tax used as-is)"}</div>
                  <table className="w-full text-xs">
                    <tbody>
                      {p.lineItems.map((li: any) => (
                        <tr key={li.vehicleType} className="border-b border-zinc-50">
                          <td className="py-1 text-zinc-600">{li.vehicleType}</td>
                          <td className="py-1 text-right text-zinc-500">{li.quantity} days</td>
                          <td className="py-1 text-right font-medium">{fmt(li.amount)}</td>
                        </tr>
                      ))}
                      <tr>
                        <td className="py-1 font-semibold">Subtotal</td>
                        <td></td>
                        <td className="py-1 text-right font-semibold">{fmt(p.subtotal)}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div>
        <h2 className="text-lg font-semibold mb-3">Invoice Lifecycle</h2>
        <div className="bg-white rounded-lg border border-zinc-200 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-zinc-200 text-left text-[11px] uppercase tracking-wide text-zinc-400">
                <th className="px-3 py-2">Invoice #</th>
                <th className="px-3 py-2">Hotel</th>
                <th className="px-3 py-2">Period</th>
                <th className="px-3 py-2 text-right">Total Due</th>
                <th className="px-3 py-2">Due Date</th>
                <th className="px-3 py-2">Status</th>
                <th className="px-3 py-2">Actions</th>
              </tr>
            </thead>
            <tbody>
              {invoices.map((inv) => (
                <tr key={inv.id} className="border-b border-zinc-100">
                  <td className="px-3 py-1.5 font-medium text-zinc-700">{inv.invoiceNumber}</td>
                  <td className="px-3 py-1.5">{inv.hotelName}</td>
                  <td className="px-3 py-1.5 whitespace-nowrap">
                    {inv.periodStart} – {inv.periodEnd}
                  </td>
                  <td className="px-3 py-1.5 text-right">{fmt(inv.totalDue)}</td>
                  <td className="px-3 py-1.5">{inv.dueDate}</td>
                  <td className="px-3 py-1.5">
                    <StatusBadge status={inv.status} />
                  </td>
                  <td className="px-3 py-1.5 space-x-2 whitespace-nowrap">
                    <a href={`/api/invoices/${inv.id}/pdf`} target="_blank" className="text-xs text-zinc-500 hover:text-zinc-900 underline">
                      PDF
                    </a>
                    <button onClick={() => sendInvoice(inv.id, inv.hotelId)} className="text-xs text-zinc-500 hover:text-zinc-900 underline">
                      Send
                    </button>
                    {inv.status !== "paid" ? (
                      <button onClick={() => setStatus(inv.id, "paid")} className="text-xs text-emerald-600 hover:text-emerald-800 underline">
                        Mark Paid
                      </button>
                    ) : (
                      <button onClick={() => setStatus(inv.id, "unpaid")} className="text-xs text-amber-600 hover:text-amber-800 underline">
                        Mark Unpaid
                      </button>
                    )}
                    <button onClick={() => removeInvoice(inv.id)} className="text-xs text-red-500 hover:text-red-700 underline">
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
              {invoices.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-3 py-6 text-center text-zinc-400">
                    No invoices generated yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  const colors: Record<string, string> = {
    draft: "bg-zinc-100 text-zinc-600",
    sent: "bg-blue-100 text-blue-700",
    paid: "bg-emerald-100 text-emerald-700",
    unpaid: "bg-amber-100 text-amber-700",
  };
  return <span className={`text-[11px] px-2 py-0.5 rounded-full ${colors[status] ?? ""}`}>{status}</span>;
}
