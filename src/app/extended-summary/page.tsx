"use client";
import { useEffect, useState } from "react";
import { useApp } from "@/lib/context/AppContext";

function fmt(v: string | number | null) {
  if (v === null || v === undefined) return "—";
  return parseFloat(v as string).toLocaleString("en-US", { style: "currency", currency: "USD" });
}

const SOURCES = ["online", "transient", "monthly", "hotel"] as const;

export default function ExtendedSummaryPage() {
  const { garageId, month } = useApp();
  const [data, setData] = useState<any>(null);

  useEffect(() => {
    if (!garageId) return;
    fetch(`/api/extended-summary?garageId=${garageId}&month=${month}`).then((r) => r.json()).then(setData);
  }, [garageId, month]);

  if (!data) return <div className="text-zinc-400 text-sm">Loading…</div>;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Extended Monthly Summary</h1>
        <p className="text-sm text-zinc-500">Revenue by source, budget variance, rate comparisons, and day-of-week traffic patterns.</p>
      </div>

      <div className="bg-white rounded-lg border border-zinc-200 overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-zinc-200 text-left text-[11px] uppercase tracking-wide text-zinc-400">
              <th className="px-3 py-2">Source</th>
              <th className="px-3 py-2 text-right">Tickets</th>
              <th className="px-3 py-2 text-right">Gross Revenue</th>
              <th className="px-3 py-2 text-right">Net Revenue</th>
              <th className="px-3 py-2 text-right">Budget Variance</th>
              <th className="px-3 py-2 text-right">Actual Gross Rate</th>
              <th className="px-3 py-2 text-right">Actual Net Rate</th>
              <th className="px-3 py-2 text-right">Rate Var (Gross)</th>
              <th className="px-3 py-2 text-right">Rate Var (Net)</th>
            </tr>
          </thead>
          <tbody>
            {SOURCES.map((s) => {
              const src = data.bySource[s];
              const variance = data.budgetVariance[s];
              const rate = data.rateComparisons[s];
              return (
                <tr key={s} className="border-b border-zinc-100">
                  <td className="px-3 py-2 capitalize font-medium text-zinc-800">{s}</td>
                  <td className="px-3 py-2 text-right">{src.tickets}</td>
                  <td className="px-3 py-2 text-right">{fmt(src.grossRevenue)}</td>
                  <td className="px-3 py-2 text-right">{fmt(src.netRevenue)}</td>
                  <td className={`px-3 py-2 text-right ${variance == null ? "text-zinc-400" : parseFloat(variance) >= 0 ? "text-emerald-600" : "text-red-600"}`}>
                    {variance == null ? "No budget" : fmt(variance)}
                  </td>
                  <td className="px-3 py-2 text-right">{rate?.actualGrossRate ? fmt(rate.actualGrossRate) : "—"}</td>
                  <td className="px-3 py-2 text-right">{rate?.actualNetRate ? fmt(rate.actualNetRate) : "—"}</td>
                  <td className={`px-3 py-2 text-right ${rate?.varianceGross == null ? "text-zinc-400" : parseFloat(rate.varianceGross) >= 0 ? "text-emerald-600" : "text-red-600"}`}>
                    {rate?.varianceGross != null ? fmt(rate.varianceGross) : "—"}
                  </td>
                  <td className={`px-3 py-2 text-right ${rate?.varianceNet == null ? "text-zinc-400" : parseFloat(rate.varianceNet) >= 0 ? "text-emerald-600" : "text-red-600"}`}>
                    {rate?.varianceNet != null ? fmt(rate.varianceNet) : "—"}
                  </td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr className="border-t-2 border-zinc-300 font-semibold bg-zinc-50">
              <td className="px-3 py-2">Total</td>
              <td className="px-3 py-2 text-right"></td>
              <td className="px-3 py-2 text-right"></td>
              <td className="px-3 py-2 text-right">{fmt(data.totalNetRevenue)}</td>
              <td className={`px-3 py-2 text-right ${data.budgetVariance.total == null ? "text-zinc-400" : parseFloat(data.budgetVariance.total) >= 0 ? "text-emerald-600" : "text-red-600"}`}>
                {data.budgetVariance.total == null ? "No budget" : fmt(data.budgetVariance.total)}
              </td>
              <td colSpan={4}></td>
            </tr>
          </tfoot>
        </table>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card label="Payroll Total" value={fmt(data.expenses.payrollTotal)} />
        <Card label="Operating Expenses" value={fmt(data.expenses.operatingExpenses)} />
        <Card label="Total Expenses" value={fmt(data.expenses.totalExpenses)} />
        <Card label="Operating Profit" value={data.operatingProfit !== null ? fmt(data.operatingProfit) : "No expense data"} accent={data.operatingProfit !== null && parseFloat(data.operatingProfit) < 0} />
      </div>

      <div>
        <h2 className="text-lg font-semibold mb-3">Day-of-Week Traffic Patterns</h2>
        <div className="bg-white rounded-lg border border-zinc-200 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-zinc-200 text-left text-[11px] uppercase tracking-wide text-zinc-400">
                <th className="px-3 py-2">Weekday</th>
                <th className="px-3 py-2 text-right">Avg Cars</th>
                <th className="px-3 py-2 text-right">Transient</th>
                <th className="px-3 py-2 text-right">Online</th>
                <th className="px-3 py-2 text-right">Hotel</th>
                <th className="px-3 py-2 text-right">Monthly</th>
                <th className="px-3 py-2 text-right">% of Total</th>
                <th className="px-3 py-2 text-right">Facility Util.</th>
                <th className="px-3 py-2 text-right">Avg Net Ticket</th>
              </tr>
            </thead>
            <tbody>
              {data.dayOfWeek.map((row: any) => (
                <tr key={row.weekday} className="border-b border-zinc-100">
                  <td className="px-3 py-1.5 font-medium text-zinc-800">{row.weekday}</td>
                  <td className="px-3 py-1.5 text-right">{row.avgCars}</td>
                  <td className="px-3 py-1.5 text-right">{row.avgCarsBySource.transient}</td>
                  <td className="px-3 py-1.5 text-right">{row.avgCarsBySource.online}</td>
                  <td className="px-3 py-1.5 text-right">{row.avgCarsBySource.hotel}</td>
                  <td className="px-3 py-1.5 text-right">{row.avgCarsBySource.monthly}</td>
                  <td className="px-3 py-1.5 text-right">{row.pctOfTotal}%</td>
                  <td className="px-3 py-1.5 text-right">{row.facilityUtilization ? `${row.facilityUtilization}%` : "—"}</td>
                  <td className="px-3 py-1.5 text-right">{fmt(row.avgNetTicketByDay)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-zinc-400 mt-2">Percentages sum to exactly 100% via the Largest Remainder Method.</p>
      </div>
    </div>
  );
}

function Card({ label, value, accent }: { label: string; value: any; accent?: boolean }) {
  return (
    <div className="rounded-lg border border-zinc-200 bg-white p-4">
      <div className="text-[11px] uppercase tracking-wide text-zinc-400">{label}</div>
      <div className={`text-lg font-semibold mt-1 ${accent ? "text-red-600" : "text-zinc-900"}`}>{value}</div>
    </div>
  );
}
