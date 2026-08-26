"use client";
import { useEffect, useState } from "react";
import { useApp } from "@/lib/context/AppContext";

function fmt(v: string | null) {
  if (v === null) return "—";
  return parseFloat(v).toLocaleString("en-US", { style: "currency", currency: "USD" });
}

export default function TransientBreakdownPage() {
  const { garageId, month } = useApp();
  const [data, setData] = useState<any>(null);

  useEffect(() => {
    if (!garageId) return;
    fetch(`/api/transient-breakdown?garageId=${garageId}&month=${month}`).then((r) => r.json()).then(setData);
  }, [garageId, month]);

  if (!data) return <div className="text-zinc-400 text-sm">Loading…</div>;

  const maxHourly = Math.max(...data.hourly.entryByHour, 1);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Transient Breakdown</h1>
        <p className="text-sm text-zinc-500">Rate, duration, calendar, and hourly analysis for walk-up and online transient tickets.</p>
      </div>

      <div className="bg-white rounded-lg border border-zinc-200 overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-zinc-200 text-left text-[11px] uppercase tracking-wide text-zinc-400">
              <th className="px-3 py-2">Rate</th>
              <th className="px-3 py-2 text-right">Tickets</th>
              <th className="px-3 py-2 text-right">Gross Revenue</th>
              <th className="px-3 py-2 text-right">Net Revenue</th>
              <th className="px-3 py-2 text-right">Avg Stay (hrs)</th>
              <th className="px-3 py-2 text-right">Avg $/hr</th>
            </tr>
          </thead>
          <tbody>
            {data.rateSummary.map((r: any, i: number) => (
              <tr key={i} className="border-b border-zinc-100">
                <td className="px-3 py-1.5">{r.label}</td>
                <td className="px-3 py-1.5 text-right">{r.tickets}</td>
                <td className="px-3 py-1.5 text-right">{fmt(r.grossRevenue)}</td>
                <td className="px-3 py-1.5 text-right">{fmt(r.netRevenue)}</td>
                <td className="px-3 py-1.5 text-right">{r.avgStayHours ?? "—"}</td>
                <td className="px-3 py-1.5 text-right">{r.avgPricePerHour ? fmt(r.avgPricePerHour) : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div>
        <h2 className="text-lg font-semibold mb-3">Weekday Averages</h2>
        <div className="grid grid-cols-7 gap-2">
          {data.weekday.map((w: any) => (
            <div key={w.weekday} className="bg-white rounded-lg border border-zinc-200 p-3 text-center">
              <div className="text-[11px] text-zinc-400">{w.weekday.slice(0, 3)}</div>
              <div className="text-lg font-semibold text-zinc-800">{w.avgTickets}</div>
            </div>
          ))}
        </div>
      </div>

      <div>
        <h2 className="text-lg font-semibold mb-3">Daily Grid (by rate category)</h2>
        <div className="bg-white rounded-lg border border-zinc-200 overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-zinc-200 text-left text-[10px] uppercase tracking-wide text-zinc-400">
                <th className="px-2 py-2">Date</th>
                {data.rateLabels.map((l: string) => (
                  <th key={l} className="px-2 py-2 text-right whitespace-nowrap">
                    {l}
                  </th>
                ))}
                <th className="px-2 py-2 text-right">Total</th>
              </tr>
            </thead>
            <tbody>
              {data.grid.map((row: any) => (
                <tr key={row.businessDate} className="border-b border-zinc-50">
                  <td className="px-2 py-1 whitespace-nowrap font-medium text-zinc-700">{row.businessDate}</td>
                  {data.rateLabels.map((l: string) => (
                    <td key={l} className="px-2 py-1 text-right text-zinc-500">
                      {row.byRate[l] ?? ""}
                    </td>
                  ))}
                  <td className="px-2 py-1 text-right font-semibold">{row.total}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div>
          <h2 className="text-lg font-semibold mb-3">Entry Hour Rollup</h2>
          <HourlyBars data={data.hourly.entryByHour} max={maxHourly} />
        </div>
        <div>
          <h2 className="text-lg font-semibold mb-3">Payment Hour Rollup</h2>
          <HourlyBars data={data.hourly.paymentByHour} max={Math.max(...data.hourly.paymentByHour, 1)} />
        </div>
      </div>
    </div>
  );
}

function HourlyBars({ data, max }: { data: number[]; max: number }) {
  return (
    <div className="bg-white rounded-lg border border-zinc-200 p-4 flex items-end gap-1 h-40">
      {data.map((v, h) => (
        <div key={h} className="flex-1 flex flex-col items-center gap-1" title={`${h}:00 — ${v}`}>
          <div className="w-full bg-zinc-800 rounded-t" style={{ height: `${(v / max) * 100}%`, minHeight: v > 0 ? 2 : 0 }} />
          {h % 3 === 0 && <div className="text-[9px] text-zinc-400">{h}</div>}
        </div>
      ))}
    </div>
  );
}
