"use client";
import { useEffect, useMemo, useState } from "react";
import { useApp } from "@/lib/context/AppContext";
import { useColumnConfig } from "@/hooks/useColumnConfig";
import { ColumnCustomizerButton } from "@/components/ColumnCustomizer";

function fmt(v: string) {
  return parseFloat(v).toLocaleString("en-US", { style: "currency", currency: "USD" });
}

const COLUMNS = [
  { key: "businessDate", label: "Date" },
  { key: "garageName", label: "Garage" },
  { key: "ticketsActivity", label: "Activity" },
  { key: "ticketsPaid", label: "Paid" },
  { key: "ticketsVoid", label: "Void" },
  { key: "ticketsZero", label: "Zero" },
  { key: "ticketsNoCharge", label: "No Charge" },
  { key: "ticketsTransient", label: "Transient" },
  { key: "ticketsMonthly", label: "Monthly" },
  { key: "ticketsMisc", label: "Misc" },
  { key: "grossRevenue", label: "Gross Revenue" },
  { key: "netRevenue", label: "Net Revenue" },
  { key: "grossCash", label: "Cash" },
  { key: "grossCc", label: "Credit Card" },
  { key: "grossCharge", label: "Charge" },
  { key: "taxTotal", label: "Tax" },
  { key: "ccFeeTotal", label: "CC Fees" },
  { key: "tipsTotal", label: "Tips" },
];

const MONEY_KEYS = new Set(["grossRevenue", "netRevenue", "grossCash", "grossCc", "grossCharge", "taxTotal", "ccFeeTotal", "tipsTotal"]);

function monthBounds(month: string) {
  const [y, m] = month.split("-").map(Number);
  const start = `${month}-01`;
  const lastDay = new Date(y, m, 0).getDate();
  const end = `${month}-${String(lastDay).padStart(2, "0")}`;
  return { start, end };
}

export default function ShiftReportPage() {
  const { garages, garageId, month } = useApp();
  const bounds = useMemo(() => monthBounds(month), [month]);
  const [start, setStart] = useState(bounds.start);
  const [end, setEnd] = useState(bounds.end);
  const [checkedGarages, setCheckedGarages] = useState<Set<string>>(new Set());
  const [rows, setRows] = useState<any[]>([]);
  const [totals, setTotals] = useState<any>(null);
  const [breakdown, setBreakdown] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setStart(bounds.start);
    setEnd(bounds.end);
  }, [bounds.start, bounds.end]);

  useEffect(() => {
    setCheckedGarages(new Set(garages.map((g) => g.id)));
  }, [garages]);

  const cfg = useColumnConfig("shift-report", COLUMNS);

  useEffect(() => {
    if (checkedGarages.size === 0 || !start || !end) return;
    setLoading(true);
    const ids = Array.from(checkedGarages).join(",");
    fetch(`/api/shift-report?garageIds=${ids}&start=${start}&end=${end}`)
      .then((r) => r.json())
      .then((data) => {
        setRows(data.rows);
        setTotals(data.totals);
        setLoading(false);
      });
  }, [checkedGarages, start, end]);

  useEffect(() => {
    if (!garageId || !start || !end) return;
    fetch(`/api/shift-report/breakdown?garageId=${garageId}&start=${start}&end=${end}`)
      .then((r) => r.json())
      .then(setBreakdown);
  }, [garageId, start, end]);

  function toggleGarage(id: string) {
    setCheckedGarages((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  const cols = cfg.visibleOrderedColumns;

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Shift Report</h1>
          <p className="text-sm text-zinc-500">Daily rollup per garage. Sorted by business date, then garage name.</p>
        </div>
        <ColumnCustomizerButton cfg={cfg} />
      </div>

      <div className="bg-white rounded-lg border border-zinc-200 p-4 flex flex-wrap gap-6 items-end">
        <div>
          <label className="block text-[11px] uppercase tracking-wide text-zinc-400 mb-1">Start Date</label>
          <input type="date" value={start} onChange={(e) => setStart(e.target.value)} className="text-sm border border-zinc-300 rounded px-2 py-1.5" />
        </div>
        <div>
          <label className="block text-[11px] uppercase tracking-wide text-zinc-400 mb-1">End Date</label>
          <input type="date" value={end} onChange={(e) => setEnd(e.target.value)} className="text-sm border border-zinc-300 rounded px-2 py-1.5" />
        </div>
        <div className="flex flex-wrap gap-3">
          {garages.map((g) => (
            <label key={g.id} className="flex items-center gap-1.5 text-sm text-zinc-600">
              <input type="checkbox" checked={checkedGarages.has(g.id)} onChange={() => toggleGarage(g.id)} className="rounded border-zinc-300" />
              {g.displayName}
            </label>
          ))}
        </div>
      </div>

      <div className="bg-white rounded-lg border border-zinc-200 overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-zinc-200 text-left text-[11px] uppercase tracking-wide text-zinc-400">
              {cols.map((c) => (
                <th key={c.key} className="px-3 py-2 whitespace-nowrap">
                  {c.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={cols.length} className="px-3 py-6 text-center text-zinc-400">
                  Loading…
                </td>
              </tr>
            ) : (
              rows.map((r, i) => (
                <tr key={i} className="border-b border-zinc-100 hover:bg-zinc-50">
                  {cols.map((c) => (
                    <td key={c.key} className="px-3 py-1.5 whitespace-nowrap">
                      {MONEY_KEYS.has(c.key) ? fmt(r[c.key]) : r[c.key]}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
          {totals && (
            <tfoot>
              <tr className="border-t-2 border-zinc-300 font-semibold bg-zinc-50">
                {cols.map((c, i) => (
                  <td key={c.key} className="px-3 py-2 whitespace-nowrap">
                    {i === 0 ? "Grand Total" : MONEY_KEYS.has(c.key) ? fmt(totals[c.key]) : c.key === "garageName" ? "" : totals[c.key]}
                  </td>
                ))}
              </tr>
            </tfoot>
          )}
        </table>
      </div>

      {breakdown && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <BreakdownCard title="Rate Breakdown (Transient)" rows={breakdown.rateBreakdown} labelKey="rateName" />
          <BreakdownCard title="Monthly Breakdown (Contract Type)" rows={breakdown.monthlyBreakdown} labelKey="contractType" />
          <BreakdownCard title="Payment Summary" rows={breakdown.paymentSummary} labelKey="label" />
          <div className="bg-white rounded-lg border border-zinc-200 p-4">
            <h3 className="text-sm font-semibold text-zinc-700 mb-2">Miscellaneous Summary</h3>
            <div className="text-sm text-zinc-600">
              {breakdown.miscSummary.ticketCount} tickets · {fmt(breakdown.miscSummary.totalAmount)}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function BreakdownCard({ title, rows, labelKey }: { title: string; rows: any[]; labelKey: string }) {
  return (
    <div className="bg-white rounded-lg border border-zinc-200 p-4">
      <h3 className="text-sm font-semibold text-zinc-700 mb-2">{title}</h3>
      <table className="w-full text-sm">
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td className="text-zinc-400 py-1">No data</td>
            </tr>
          ) : (
            rows.map((r, i) => (
              <tr key={i} className="border-b border-zinc-50 last:border-0">
                <td className="py-1 text-zinc-600">{r[labelKey]}</td>
                <td className="py-1 text-zinc-500 text-right">{r.ticketCount}</td>
                <td className="py-1 text-right font-medium">{fmt(r.totalAmount)}</td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
