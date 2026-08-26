"use client";
import { useEffect, useState } from "react";
import { useApp } from "@/lib/context/AppContext";
import { useColumnConfig } from "@/hooks/useColumnConfig";
import { ColumnCustomizerButton } from "@/components/ColumnCustomizer";

function fmt(v: string) {
  return parseFloat(v).toLocaleString("en-US", { style: "currency", currency: "USD" });
}

const MAIN_COLUMNS = [
  { key: "businessDate", label: "Date" },
  { key: "ticketsTransient", label: "Transient #" },
  { key: "revenueTransient", label: "Transient $" },
  { key: "ticketsOnline", label: "Online #" },
  { key: "revenueOnline", label: "Online $" },
  { key: "ticketsHotel", label: "Hotel #" },
  { key: "revenueHotel", label: "Hotel $" },
  { key: "ticketsMonthly", label: "Monthly #" },
  { key: "revenueMonthly", label: "Monthly $" },
  { key: "revenueCollected", label: "Revenue Collected" },
  { key: "ccTotal", label: "CC Total" },
  { key: "dailyCash", label: "Daily Cash" },
  { key: "cumulativeCash", label: "Cumulative Cash" },
  { key: "deposited", label: "Deposited" },
  { key: "totalDepositDue", label: "Total Deposit Due" },
  { key: "amountRemaining", label: "Amount Remaining" },
];
const MONEY_KEYS = new Set(["revenueTransient", "revenueOnline", "revenueHotel", "revenueMonthly", "revenueCollected", "ccTotal", "dailyCash", "cumulativeCash", "deposited", "totalDepositDue", "amountRemaining"]);

export default function DepositRecapPage() {
  const { garageId, month } = useApp();
  const [rows, setRows] = useState<any[]>([]);
  const [cc, setCc] = useState<any>(null);
  const mainCfg = useColumnConfig("deposit-recap-main", MAIN_COLUMNS, garageId);

  useEffect(() => {
    if (!garageId) return;
    fetch(`/api/deposit-recap?garageId=${garageId}&month=${month}`).then((r) => r.json()).then(setRows);
    fetch(`/api/deposit-recap/cc?garageId=${garageId}&month=${month}`).then((r) => r.json()).then(setCc);
  }, [garageId, month]);

  const ccColumns = cc ? [{ key: "businessDate", label: "Date" }, ...cc.labels.map((l: string) => ({ key: l, label: l })), { key: "dayTotal", label: "Day Total" }] : [];
  const ccCfg = useColumnConfig("deposit-recap-cc", ccColumns, garageId);

  const mainCols = mainCfg.visibleOrderedColumns;
  const ccCols = ccCfg.visibleOrderedColumns;

  const last = rows[rows.length - 1];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Deposit Recap</h1>
        <p className="text-sm text-zinc-500">Cash owed vs. deposited. Cash balance resets to $0.00 at the start of each month.</p>
      </div>

      {last && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <Card label="Cumulative Cash Owed" value={fmt(last.cumulativeCash)} />
          <Card label="Total Deposit Due" value={fmt(last.totalDepositDue)} />
          <Card
            label="Amount Remaining"
            value={fmt(last.amountRemaining)}
            accent={parseFloat(last.amountRemaining) > 0.005}
          />
          <Card label="Fully Reconciled?" value={Math.abs(parseFloat(last.amountRemaining)) < 0.005 ? "Yes" : "No"} />
        </div>
      )}

      <div className="flex justify-between items-center">
        <h2 className="text-lg font-semibold">Daily Recap</h2>
        <ColumnCustomizerButton cfg={mainCfg} />
      </div>
      <div className="bg-white rounded-lg border border-zinc-200 overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-zinc-200 text-left text-[11px] uppercase tracking-wide text-zinc-400">
              {mainCols.map((c) => (
                <th key={c.key} className="px-3 py-2 whitespace-nowrap">
                  {c.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i} className="border-b border-zinc-100 hover:bg-zinc-50">
                {mainCols.map((c) => (
                  <td key={c.key} className="px-3 py-1.5 whitespace-nowrap">
                    {MONEY_KEYS.has(c.key) ? fmt(r[c.key]) : r[c.key]}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {cc && (
        <>
          <div className="flex justify-between items-center">
            <h2 className="text-lg font-semibold">Credit Card / Provider Breakdown</h2>
            <ColumnCustomizerButton cfg={ccCfg} />
          </div>
          <div className="bg-white rounded-lg border border-zinc-200 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-zinc-200 text-left text-[11px] uppercase tracking-wide text-zinc-400">
                  {ccCols.map((c) => (
                    <th key={c.key} className="px-3 py-2 whitespace-nowrap">
                      {c.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {cc.rows.map((r: any, i: number) => (
                  <tr key={i} className="border-b border-zinc-100 hover:bg-zinc-50">
                    {ccCols.map((c) => (
                      <td key={c.key} className="px-3 py-1.5 whitespace-nowrap">
                        {c.key === "businessDate" ? r.businessDate : c.key === "dayTotal" ? fmt(r.dayTotal) : fmt(r.byLabel[c.key] ?? "0.00")}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-zinc-300 font-semibold bg-zinc-50">
                  {ccCols.map((c, i) => {
                    if (c.key === "businessDate") return <td key={c.key} className="px-3 py-2">Total (% of tickets)</td>;
                    if (c.key === "dayTotal") return <td key={c.key} className="px-3 py-2"></td>;
                    const col = cc.columnTotals.find((ct: any) => ct.label === c.key);
                    return (
                      <td key={c.key} className="px-3 py-2 whitespace-nowrap">
                        {col ? `${fmt(col.amount)} (${col.percentage}%)` : "—"}
                      </td>
                    );
                  })}
                </tr>
              </tfoot>
            </table>
          </div>
        </>
      )}
    </div>
  );
}

function Card({ label, value, accent }: { label: string; value: any; accent?: boolean }) {
  return (
    <div className="rounded-lg border border-zinc-200 bg-white p-4">
      <div className="text-[11px] uppercase tracking-wide text-zinc-400">{label}</div>
      <div className={`text-lg font-semibold mt-1 ${accent ? "text-amber-600" : "text-zinc-900"}`}>{value}</div>
    </div>
  );
}
