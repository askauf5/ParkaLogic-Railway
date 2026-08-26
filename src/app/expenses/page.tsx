"use client";
import { useEffect, useMemo, useState } from "react";
import { useApp } from "@/lib/context/AppContext";

function fmt(v: string | null) {
  if (v === null) return "—";
  return parseFloat(v).toLocaleString("en-US", { style: "currency", currency: "USD" });
}

function monthBounds(month: string) {
  const [y, m] = month.split("-").map(Number);
  const start = `${month}-01`;
  const lastDay = new Date(y, m, 0).getDate();
  const end = `${month}-${String(lastDay).padStart(2, "0")}`;
  return { start, end, lastDay };
}

export default function ExpensesPage() {
  const { garageId, month } = useApp();
  const bounds = useMemo(() => monthBounds(month), [month]);
  const [rows, setRows] = useState<any[]>([]);
  const [agg, setAgg] = useState<any>(null);
  const [bulk, setBulk] = useState({ payrollHourlyRate: "20.00", payrollHours: "40", operatingExpenses: "100.00" });
  const [editing, setEditing] = useState<Record<string, { rate: string; hours: string; opex: string; notes: string }>>({});
  const [saving, setSaving] = useState<string | null>(null);

  function load() {
    if (!garageId) return;
    fetch(`/api/expenses?garageId=${garageId}&start=${bounds.start}&end=${bounds.end}`)
      .then((r) => r.json())
      .then((data) => {
        setRows(data.rows);
        setAgg(data.agg);
      });
  }

  useEffect(load, [garageId, month]);

  const rowByDate = new Map(rows.map((r) => [r.businessDate, r]));
  const dates: string[] = [];
  for (let d = 1; d <= bounds.lastDay; d++) dates.push(`${month}-${String(d).padStart(2, "0")}`);

  async function saveDay(businessDate: string) {
    const e = editing[businessDate];
    const existing = rowByDate.get(businessDate);
    setSaving(businessDate);
    await fetch("/api/expenses", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        garageId,
        businessDate,
        payrollHourlyRate: e?.rate !== undefined ? parseFloat(e.rate) : existing?.payrollHourlyRate ?? null,
        payrollHours: e?.hours !== undefined ? parseFloat(e.hours) : existing?.payrollHours ?? null,
        payrollTotal: null,
        operatingExpenses: e?.opex !== undefined ? e.opex : existing?.operatingExpenses ?? null,
        notes: e?.notes !== undefined ? e.notes : existing?.notes ?? null,
      }),
    });
    setSaving(null);
    load();
  }

  async function applyBulk() {
    await fetch("/api/expenses/bulk", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        garageId,
        monthStart: bounds.start,
        monthEnd: bounds.end,
        payrollHourlyRate: parseFloat(bulk.payrollHourlyRate),
        payrollHours: parseFloat(bulk.payrollHours),
        operatingExpenses: bulk.operatingExpenses,
      }),
    });
    load();
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Daily Expense Management</h1>
        <p className="text-sm text-zinc-500">Manually entered payroll and operating expenses, per business date.</p>
      </div>

      {agg && (
        <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
          <Card label="Payroll Total" value={fmt(agg.payrollTotal)} />
          <Card label="Payroll Hours" value={agg.payrollHours ?? "—"} />
          <Card label="Weighted Avg Rate" value={agg.weightedAvgRate ? fmt(agg.weightedAvgRate) : "—"} />
          <Card label="Operating Expenses" value={fmt(agg.operatingExpenses)} />
          <Card label="Total Expenses" value={fmt(agg.totalExpenses)} />
        </div>
      )}

      <div className="bg-white rounded-lg border border-zinc-200 p-4">
        <h2 className="text-sm font-semibold text-zinc-700 mb-3">Bulk Entry — apply the same values to every day this month</h2>
        <div className="flex flex-wrap gap-4 items-end">
          <Field label="Hourly Rate">
            <input value={bulk.payrollHourlyRate} onChange={(e) => setBulk({ ...bulk, payrollHourlyRate: e.target.value })} className="text-sm border border-zinc-300 rounded px-2 py-1.5 w-28" />
          </Field>
          <Field label="Hours">
            <input value={bulk.payrollHours} onChange={(e) => setBulk({ ...bulk, payrollHours: e.target.value })} className="text-sm border border-zinc-300 rounded px-2 py-1.5 w-24" />
          </Field>
          <Field label="Operating Expenses">
            <input value={bulk.operatingExpenses} onChange={(e) => setBulk({ ...bulk, operatingExpenses: e.target.value })} className="text-sm border border-zinc-300 rounded px-2 py-1.5 w-28" />
          </Field>
          <button onClick={applyBulk} className="text-sm px-4 py-1.5 rounded bg-zinc-900 text-white hover:bg-zinc-700">
            Apply to All Days
          </button>
        </div>
      </div>

      <div className="bg-white rounded-lg border border-zinc-200 overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-zinc-200 text-left text-[11px] uppercase tracking-wide text-zinc-400">
              <th className="px-3 py-2">Date</th>
              <th className="px-3 py-2">Hourly Rate</th>
              <th className="px-3 py-2">Hours</th>
              <th className="px-3 py-2">Payroll Total</th>
              <th className="px-3 py-2">Operating Expenses</th>
              <th className="px-3 py-2">Notes</th>
              <th className="px-3 py-2"></th>
            </tr>
          </thead>
          <tbody>
            {dates.map((d) => {
              const r = rowByDate.get(d);
              const e = editing[d] ?? { rate: r?.payrollHourlyRate?.toString() ?? "", hours: r?.payrollHours?.toString() ?? "", opex: r?.operatingExpenses ?? "", notes: r?.notes ?? "" };
              return (
                <tr key={d} className="border-b border-zinc-100">
                  <td className="px-3 py-1.5 whitespace-nowrap font-medium text-zinc-700">{d}</td>
                  <td className="px-3 py-1">
                    <input
                      value={e.rate}
                      onChange={(ev) => setEditing({ ...editing, [d]: { ...e, rate: ev.target.value } })}
                      className="w-20 text-sm border border-zinc-200 rounded px-1.5 py-1"
                    />
                  </td>
                  <td className="px-3 py-1">
                    <input
                      value={e.hours}
                      onChange={(ev) => setEditing({ ...editing, [d]: { ...e, hours: ev.target.value } })}
                      className="w-16 text-sm border border-zinc-200 rounded px-1.5 py-1"
                    />
                  </td>
                  <td className="px-3 py-1.5 text-zinc-500">{fmt(r?.payrollTotal ?? null)}</td>
                  <td className="px-3 py-1">
                    <input
                      value={e.opex}
                      onChange={(ev) => setEditing({ ...editing, [d]: { ...e, opex: ev.target.value } })}
                      className="w-24 text-sm border border-zinc-200 rounded px-1.5 py-1"
                    />
                  </td>
                  <td className="px-3 py-1">
                    <input
                      value={e.notes}
                      onChange={(ev) => setEditing({ ...editing, [d]: { ...e, notes: ev.target.value } })}
                      className="w-40 text-sm border border-zinc-200 rounded px-1.5 py-1"
                      placeholder={r ? "" : "No data entered"}
                    />
                  </td>
                  <td className="px-3 py-1">
                    <button onClick={() => saveDay(d)} disabled={saving === d} className="text-xs px-2 py-1 rounded bg-zinc-100 hover:bg-zinc-200 text-zinc-700">
                      {saving === d ? "Saving…" : "Save"}
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Card({ label, value }: { label: string; value: any }) {
  return (
    <div className="rounded-lg border border-zinc-200 bg-white p-4">
      <div className="text-[11px] uppercase tracking-wide text-zinc-400">{label}</div>
      <div className="text-lg font-semibold mt-1 text-zinc-900">{value}</div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="block text-[11px] uppercase tracking-wide text-zinc-400 mb-1">{label}</label>
      {children}
    </div>
  );
}
