"use client";
import { useEffect, useMemo, useState } from "react";
import { useApp } from "@/lib/context/AppContext";
import { useColumnConfig } from "@/hooks/useColumnConfig";
import { ColumnCustomizerButton } from "@/components/ColumnCustomizer";

function heatColor(pct: number | null): string {
  if (pct === null) return "bg-zinc-50";
  if (pct === 0) return "bg-zinc-50";
  if (pct < 20) return "bg-emerald-100";
  if (pct < 40) return "bg-emerald-200";
  if (pct < 60) return "bg-amber-200";
  if (pct < 80) return "bg-orange-300";
  return "bg-red-400";
}

export default function OccupancyPage() {
  const { garageId, month, garages } = useApp();
  const [data, setData] = useState<any>(null);
  const garage = garages.find((g) => g.id === garageId);

  useEffect(() => {
    if (!garageId) return;
    setData(null);
    fetch(`/api/occupancy?garageId=${garageId}&month=${month}`).then((r) => r.json()).then(setData);
  }, [garageId, month]);

  const hourColumns = useMemo(() => (data ? data.hourOrder.map((h: string) => ({ key: h, label: h })) : []), [data]);
  const cfg = useColumnConfig("occupancy-hours", hourColumns, garageId);
  const visibleHours = cfg.visibleOrderedColumns.map((c) => c.key);

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Occupancy Report</h1>
          <p className="text-sm text-zinc-500">
            Vehicles present per hour. Business day runs 6:00 AM–5:59 AM, {garage?.timezone}.
            {garage?.totalSpaces ? ` Capacity: ${garage.totalSpaces} spaces.` : " Total spaces not configured — showing raw counts only."}
          </p>
        </div>
        {hourColumns.length > 0 && <ColumnCustomizerButton cfg={cfg} />}
      </div>

      {!data ? (
        <div className="text-zinc-400 text-sm">Loading…</div>
      ) : (
        <div className="bg-white rounded-lg border border-zinc-200 overflow-x-auto">
          <table className="text-xs">
            <thead>
              <tr>
                <th className="sticky left-0 bg-white px-3 py-2 text-left text-[11px] uppercase tracking-wide text-zinc-400 border-b border-zinc-200">
                  Date
                </th>
                {visibleHours.map((h) => (
                  <th key={h} className="px-2 py-2 text-center text-[10px] text-zinc-400 border-b border-zinc-200 whitespace-nowrap">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.dates.map((row: any) => (
                <tr key={row.businessDate}>
                  <td className="sticky left-0 bg-white px-3 py-1 whitespace-nowrap border-b border-zinc-50 font-medium text-zinc-700">
                    {row.businessDate}
                  </td>
                  {visibleHours.map((h: string) => {
                    const idx = data.hourOrder.indexOf(h);
                    const cell = row.cells[idx];
                    const pct = cell?.occupancyPct !== null && cell?.occupancyPct !== undefined ? parseFloat(cell.occupancyPct) : cell ? null : 0;
                    return (
                      <td
                        key={h}
                        title={cell ? `${cell.totalCount} vehicles (${cell.transientCount} transient, ${cell.monthlyCount} monthly)${cell.occupancyPct ? ` — ${cell.occupancyPct}%` : ""}` : "0"}
                        className={`px-2 py-1 text-center border-b border-zinc-50 ${heatColor(cell ? (cell.occupancyPct !== null ? parseFloat(cell.occupancyPct) : null) : 0)}`}
                      >
                        {cell ? cell.totalCount : ""}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="flex gap-3 items-center text-xs text-zinc-500">
        <span>Utilization:</span>
        <Legend color="bg-emerald-100" label="0–20%" />
        <Legend color="bg-emerald-200" label="20–40%" />
        <Legend color="bg-amber-200" label="40–60%" />
        <Legend color="bg-orange-300" label="60–80%" />
        <Legend color="bg-red-400" label="80%+" />
      </div>
    </div>
  );
}

function Legend({ color, label }: { color: string; label: string }) {
  return (
    <span className="flex items-center gap-1">
      <span className={`inline-block w-3 h-3 rounded ${color}`} />
      {label}
    </span>
  );
}
