"use client";
import { useEffect, useState } from "react";
import { useApp } from "@/lib/context/AppContext";
import { useColumnConfig } from "@/hooks/useColumnConfig";
import { ColumnCustomizerButton } from "@/components/ColumnCustomizer";

function fmt(v: string | number | null) {
  if (v === null || v === undefined) return "—";
  return parseFloat(v as string).toLocaleString("en-US", { style: "currency", currency: "USD" });
}

const DAILY_COLUMNS = [
  { key: "businessDate", label: "Date" },
  { key: "ticketsTransient", label: "Transient" },
  { key: "ticketsWalkup", label: "Walk-up" },
  { key: "ticketsOnline", label: "Online" },
  { key: "ticketsHotel", label: "Hotel" },
  { key: "ticketsMonthly", label: "Monthly" },
  { key: "revenueTotal", label: "Total Revenue" },
  { key: "revenueNet", label: "Net Revenue" },
  { key: "revenueTransient", label: "Transient Rev" },
  { key: "revenueOnline", label: "Online Rev" },
  { key: "revenueHotel", label: "Hotel Rev" },
  { key: "revenueMonthly", label: "Monthly Rev" },
  { key: "ccFeeAmount", label: "CC Fees" },
  { key: "avgNetTicket", label: "Avg Net Ticket" },
  { key: "payrollExpense", label: "Payroll" },
  { key: "operatingExpense", label: "Op. Expense" },
];
const MONEY_KEYS = new Set([
  "revenueTotal", "revenueNet", "revenueTransient", "revenueOnline", "revenueHotel", "revenueMonthly", "ccFeeAmount", "avgNetTicket", "payrollExpense", "operatingExpense",
]);

export default function MonthlySummaryPage() {
  const { garageId, month } = useApp();
  const [summary, setSummary] = useState<any>(null);
  const [daily, setDaily] = useState<any[]>([]);
  const cfg = useColumnConfig("monthly-summary-daily", DAILY_COLUMNS, garageId);

  useEffect(() => {
    if (!garageId) return;
    fetch(`/api/monthly-summary?garageId=${garageId}&month=${month}`).then((r) => r.json()).then(setSummary);
    fetch(`/api/monthly-summary/daily?garageId=${garageId}&month=${month}`).then((r) => r.json()).then(setDaily);
  }, [garageId, month]);

  const cols = cfg.visibleOrderedColumns;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Monthly Revenue &amp; Expense Summary</h1>
        <p className="text-sm text-zinc-500">Full-month view combining transaction revenue, manual expenses, and derived profit metrics.</p>
      </div>

      {summary && (
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <Card label="Days With Data" value={summary.daysWithData} />
            <Card label="Gross Revenue" value={fmt(summary.grossRevenue)} />
            <Card label="Net Revenue" value={fmt(summary.netRevenue)} />
            <Card label="Tax" value={fmt(summary.tax)} />
            <Card label="Cash Revenue" value={fmt(summary.cashRevenue)} />
            <Card label="CC Revenue" value={fmt(summary.ccRevenue)} />
            <Card label="Charge Revenue" value={fmt(summary.chargeRevenue)} />
            <Card label="Tips" value={fmt(summary.tips)} />
          </div>

          <div className="bg-white rounded-lg border border-zinc-200 p-4">
            <h2 className="text-sm font-semibold text-zinc-700 mb-3">Revenue by Source</h2>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
              <SourceStat label="Walk-up Transient" value={summary.revenueBySource.walkupTransient} />
              <SourceStat label="Online (reservation value)" value={summary.revenueBySource.online} />
              <SourceStat label="Hotel" value={summary.revenueBySource.hotel} />
              <SourceStat label="Monthly (merged ledger)" value={summary.revenueBySource.monthly} />
            </div>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <Card label="Payroll Total" value={fmt(summary.expenses.payrollTotal)} />
            <Card label="Operating Expenses" value={fmt(summary.expenses.operatingExpenses)} />
            <Card label="Weighted Avg Rate" value={fmt(summary.expenses.weightedAvgRate)} />
            <Card
              label="Operating Profit"
              value={summary.operatingProfit !== null ? fmt(summary.operatingProfit) : "No expense data"}
              accent={summary.operatingProfit !== null && parseFloat(summary.operatingProfit) < 0}
            />
          </div>
        </>
      )}

      <div className="flex justify-between items-center">
        <h2 className="text-lg font-semibold">Daily Breakdown Grid</h2>
        <ColumnCustomizerButton cfg={cfg} />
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
            {daily.map((r, i) => (
              <tr key={i} className="border-b border-zinc-100 hover:bg-zinc-50">
                {cols.map((c) => (
                  <td key={c.key} className="px-3 py-1.5 whitespace-nowrap">
                    {MONEY_KEYS.has(c.key) ? fmt(r[c.key]) : r[c.key]}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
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

function SourceStat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="text-zinc-400 text-[11px] uppercase tracking-wide">{label}</div>
      <div className="font-medium text-zinc-800">{fmt(value)}</div>
    </div>
  );
}
