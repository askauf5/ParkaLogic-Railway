"use client";
import { useEffect, useState } from "react";
import { useApp } from "@/lib/context/AppContext";
import Link from "next/link";

function fmt(v: string | number | null | undefined) {
  if (v === null || v === undefined) return "—";
  const n = typeof v === "string" ? parseFloat(v) : v;
  return n.toLocaleString("en-US", { style: "currency", currency: "USD" });
}

export default function Dashboard() {
  const { garageId, month, garages, loading } = useApp();
  const [summary, setSummary] = useState<any>(null);
  const [extended, setExtended] = useState<any>(null);

  useEffect(() => {
    if (!garageId) return;
    fetch(`/api/monthly-summary?garageId=${garageId}&month=${month}`).then((r) => r.json()).then(setSummary);
    fetch(`/api/extended-summary?garageId=${garageId}&month=${month}`).then((r) => r.json()).then(setExtended);
  }, [garageId, month]);

  const garage = garages.find((g) => g.id === garageId);

  if (loading) return <div className="text-zinc-500 text-sm">Loading…</div>;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-zinc-900">{garage?.displayName ?? "Dashboard"}</h1>
        <p className="text-sm text-zinc-500">
          {month} · {garage?.timezone} · Overview across all reports
        </p>
      </div>

      {summary && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <StatCard label="Gross Revenue" value={fmt(summary.grossRevenue)} />
          <StatCard label="Net Revenue" value={fmt(summary.netRevenue)} />
          <StatCard label="Tickets Paid" value={summary.ticketsPaid?.toLocaleString()} />
          <StatCard label="Avg Net Ticket" value={fmt(summary.avgNetTicket)} />
          <StatCard label="Operating Profit" value={summary.operatingProfit !== null ? fmt(summary.operatingProfit) : "No expense data"} accent={summary.operatingProfit !== null && parseFloat(summary.operatingProfit) < 0 ? "danger" : "default"} />
          <StatCard label="Walk-up Transient" value={fmt(summary.revenueBySource?.walkupTransient)} />
          <StatCard label="Online" value={fmt(summary.revenueBySource?.online)} />
          <StatCard label="Hotel" value={fmt(summary.revenueBySource?.hotel)} />
        </div>
      )}

      {extended && (
        <div className="bg-white rounded-lg border border-zinc-200 p-4">
          <h2 className="text-sm font-semibold text-zinc-700 mb-3">Budget Variance (Net Revenue)</h2>
          <div className="grid grid-cols-2 md:grid-cols-5 gap-4 text-sm">
            {["online", "transient", "monthly", "hotel", "total"].map((k) => {
              const v = extended.budgetVariance?.[k];
              return (
                <div key={k}>
                  <div className="text-zinc-400 uppercase text-[11px] tracking-wide">{k}</div>
                  <div className={v == null ? "text-zinc-400" : parseFloat(v) >= 0 ? "text-emerald-600 font-medium" : "text-red-600 font-medium"}>
                    {v == null ? "No budget set" : fmt(v)}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[
          ["/shift-report", "Shift Report"],
          ["/monthly-summary", "Monthly Summary"],
          ["/extended-summary", "Extended Summary"],
          ["/deposit-recap", "Deposit Recap"],
          ["/occupancy", "Occupancy"],
          ["/transient-breakdown", "Transient Breakdown"],
          ["/expenses", "Daily Expenses"],
          ["/hotels", "Hotel Invoices"],
        ].map(([href, label]) => (
          <Link key={href} href={href} className="rounded-lg border border-zinc-200 bg-white p-4 hover:border-zinc-400 transition-colors">
            <div className="text-sm font-medium text-zinc-800">{label}</div>
            <div className="text-xs text-zinc-400 mt-1">View report →</div>
          </Link>
        ))}
      </div>
    </div>
  );
}

function StatCard({ label, value, accent }: { label: string; value: string | number; accent?: "danger" | "default" }) {
  return (
    <div className="rounded-lg border border-zinc-200 bg-white p-4">
      <div className="text-[11px] uppercase tracking-wide text-zinc-400">{label}</div>
      <div className={`text-lg font-semibold mt-1 ${accent === "danger" ? "text-red-600" : "text-zinc-900"}`}>{value}</div>
    </div>
  );
}
