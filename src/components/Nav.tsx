"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useApp } from "@/lib/context/AppContext";

const LINKS = [
  { href: "/", label: "Dashboard" },
  { href: "/shift-report", label: "Shift Report" },
  { href: "/monthly-summary", label: "Monthly Summary" },
  { href: "/extended-summary", label: "Extended Summary" },
  { href: "/deposit-recap", label: "Deposit Recap" },
  { href: "/occupancy", label: "Occupancy" },
  { href: "/transient-breakdown", label: "Transient Breakdown" },
  { href: "/expenses", label: "Daily Expenses" },
  { href: "/hotels", label: "Hotel Invoices" },
  { href: "/garages", label: "Garage Config" },
];

function monthOptions() {
  const opts: string[] = [];
  const now = new Date();
  for (let i = 0; i < 6; i++) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    opts.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`);
  }
  return opts;
}

export function Nav() {
  const pathname = usePathname();
  const { garages, garageId, setGarageId, month, setMonth, loading } = useApp();

  return (
    <div className="flex h-full flex-col w-64 shrink-0 border-r border-zinc-200 bg-zinc-50">
      <div className="px-4 py-4 border-b border-zinc-200">
        <div className="font-semibold text-zinc-900 tracking-tight">Parkalogic</div>
        <div className="text-xs text-zinc-500">Reporting Platform</div>
      </div>

      <div className="px-4 py-3 border-b border-zinc-200 space-y-2">
        <div>
          <label className="block text-[11px] uppercase tracking-wide text-zinc-400 mb-1">Garage</label>
          <select
            className="w-full text-sm rounded border border-zinc-300 bg-white px-2 py-1.5"
            value={garageId}
            onChange={(e) => setGarageId(e.target.value)}
            disabled={loading}
          >
            {garages.map((g) => (
              <option key={g.id} value={g.id}>
                {g.displayName}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-[11px] uppercase tracking-wide text-zinc-400 mb-1">Month</label>
          <select
            className="w-full text-sm rounded border border-zinc-300 bg-white px-2 py-1.5"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
          >
            {monthOptions().map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </div>
      </div>

      <nav className="flex-1 overflow-y-auto py-2">
        {LINKS.map((l) => {
          const active = pathname === l.href;
          return (
            <Link
              key={l.href}
              href={l.href}
              className={`block px-4 py-2 text-sm ${
                active ? "bg-zinc-900 text-white" : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900"
              }`}
            >
              {l.label}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
