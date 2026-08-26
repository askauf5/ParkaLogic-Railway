"use client";
import { useEffect, useState } from "react";
import { useApp } from "@/lib/context/AppContext";

export default function GaragesPage() {
  const { garages, month } = useApp();
  const [sources, setSources] = useState<any>(null);
  const [linkGroups, setLinkGroups] = useState<any[]>([]);
  const [facility, setFacility] = useState<Record<string, any>>({});
  const [budgets, setBudgets] = useState<Record<string, any>>({});
  const [linkForm, setLinkForm] = useState({ primaryId: "", secondaryId: "" });
  const [linkError, setLinkError] = useState<string | null>(null);

  function load() {
    fetch("/api/sources").then((r) => r.json()).then(setSources);
    fetch("/api/garage-links").then((r) => r.json()).then(setLinkGroups);
  }
  useEffect(load, []);

  useEffect(() => {
    const f: Record<string, any> = {};
    garages.forEach((g) => {
      f[g.id] = { totalSpaces: g.totalSpaces ?? "", monthlySpaces: g.monthlySpaces ?? "", transientSpaces: g.transientSpaces ?? "", hotelSpaces: g.hotelSpaces ?? "" };
    });
    setFacility(f);
    garages.forEach((g) => {
      fetch(`/api/garages/budget?garageId=${g.id}&month=${month}`)
        .then((r) => r.json())
        .then((b) => setBudgets((prev) => ({ ...prev, [g.id]: b ?? defaultBudget() })));
    });
  }, [garages, month]);

  function defaultBudget() {
    return {
      onlineTarget: "", transientTarget: "", monthlyTarget: "", hotelTarget: "", totalTarget: "",
      onlineGrossRateTarget: "", onlineNetRateTarget: "", transientGrossRateTarget: "", transientNetRateTarget: "",
      monthlyGrossRateTarget: "", monthlyNetRateTarget: "", hotelGrossRateTarget: "", hotelNetRateTarget: "",
    };
  }

  async function saveFacility(garageId: string) {
    const f = facility[garageId];
    await fetch("/api/garages", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: garageId,
        totalSpaces: f.totalSpaces === "" ? null : Number(f.totalSpaces),
        monthlySpaces: f.monthlySpaces === "" ? null : Number(f.monthlySpaces),
        transientSpaces: f.transientSpaces === "" ? null : Number(f.transientSpaces),
        hotelSpaces: f.hotelSpaces === "" ? null : Number(f.hotelSpaces),
      }),
    });
  }

  async function saveBudget(garageId: string) {
    const b = budgets[garageId];
    await fetch("/api/garages/budget", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ garageId, month, ...b, ...emptyToNull(b) }),
    });
  }

  function emptyToNull(b: any) {
    const out: any = {};
    Object.entries(b).forEach(([k, v]) => (out[k] = v === "" ? null : v));
    return out;
  }

  async function submitLink() {
    setLinkError(null);
    const res = await fetch("/api/garage-links", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(linkForm),
    });
    if (!res.ok) {
      const err = await res.json();
      setLinkError(err.error);
      return;
    }
    setLinkForm({ primaryId: "", secondaryId: "" });
    load();
  }

  async function unlink(secondaryId: string) {
    await fetch(`/api/garage-links?secondaryId=${secondaryId}`, { method: "DELETE" });
    load();
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold">Garage Configuration</h1>
        <p className="text-sm text-zinc-500">Facility capacity, monthly revenue budgets, ingestion sources, and non-destructive garage linking.</p>
      </div>

      <section>
        <h2 className="text-lg font-semibold mb-3">Facility Configuration</h2>
        <div className="bg-white rounded-lg border border-zinc-200 divide-y divide-zinc-100">
          {garages.map((g) => (
            <div key={g.id} className="p-4 flex flex-wrap items-end gap-4">
              <div className="min-w-[180px] font-medium text-zinc-800">{g.displayName}</div>
              {(["totalSpaces", "monthlySpaces", "transientSpaces", "hotelSpaces"] as const).map((key) => (
                <div key={key}>
                  <label className="block text-[10px] uppercase tracking-wide text-zinc-400 mb-1">{labelFor(key)}</label>
                  <input
                    value={facility[g.id]?.[key] ?? ""}
                    onChange={(e) => setFacility({ ...facility, [g.id]: { ...facility[g.id], [key]: e.target.value } })}
                    className="w-24 text-sm border border-zinc-300 rounded px-2 py-1"
                  />
                </div>
              ))}
              <button onClick={() => saveFacility(g.id)} className="text-xs px-3 py-1.5 rounded bg-zinc-900 text-white hover:bg-zinc-700">
                Save
              </button>
            </div>
          ))}
        </div>
      </section>

      <section>
        <h2 className="text-lg font-semibold mb-3">Budget Configuration — {month}</h2>
        <div className="space-y-4">
          {garages.map((g) => (
            <div key={g.id} className="bg-white rounded-lg border border-zinc-200 p-4">
              <div className="font-medium text-zinc-800 mb-3">{g.displayName}</div>
              <div className="grid grid-cols-2 md:grid-cols-5 gap-3 mb-3">
                {(["onlineTarget", "transientTarget", "monthlyTarget", "hotelTarget", "totalTarget"] as const).map((key) => (
                  <BudgetField key={key} label={humanize(key)} value={budgets[g.id]?.[key] ?? ""} onChange={(v) => setBudgets({ ...budgets, [g.id]: { ...budgets[g.id], [key]: v } })} />
                ))}
              </div>
              <div className="text-[11px] uppercase tracking-wide text-zinc-400 mb-2">Rate targets (gross / net)</div>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-3">
                {(["online", "transient", "monthly", "hotel"] as const).map((src) => (
                  <div key={src} className="flex gap-1">
                    <BudgetField label={`${src} gross`} value={budgets[g.id]?.[`${src}GrossRateTarget`] ?? ""} onChange={(v) => setBudgets({ ...budgets, [g.id]: { ...budgets[g.id], [`${src}GrossRateTarget`]: v } })} small />
                    <BudgetField label={`${src} net`} value={budgets[g.id]?.[`${src}NetRateTarget`] ?? ""} onChange={(v) => setBudgets({ ...budgets, [g.id]: { ...budgets[g.id], [`${src}NetRateTarget`]: v } })} small />
                  </div>
                ))}
              </div>
              <button onClick={() => saveBudget(g.id)} className="text-xs px-3 py-1.5 rounded bg-zinc-900 text-white hover:bg-zinc-700">
                Save Budget
              </button>
            </div>
          ))}
        </div>
      </section>

      <section>
        <h2 className="text-lg font-semibold mb-3">Ingestion Sources</h2>
        <div className="bg-white rounded-lg border border-zinc-200 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-zinc-200 text-left text-[11px] uppercase tracking-wide text-zinc-400">
                <th className="px-3 py-2">Source ID</th>
                <th className="px-3 py-2">Kind</th>
                <th className="px-3 py-2">Label</th>
                <th className="px-3 py-2">Auto-Sync (incremental cron)</th>
              </tr>
            </thead>
            <tbody>
              {sources?.all.map((s: any) => (
                <tr key={s.id} className="border-b border-zinc-100">
                  <td className="px-3 py-1.5 font-mono text-xs text-zinc-600">{s.id}</td>
                  <td className="px-3 py-1.5">{s.kind}</td>
                  <td className="px-3 py-1.5">{s.label}</td>
                  <td className="px-3 py-1.5">{s.autoSync ? "Yes" : "Manual only"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section>
        <h2 className="text-lg font-semibold mb-3">Non-Destructive Garage Linking</h2>
        <p className="text-sm text-zinc-500 mb-3">
          Linking associates two garage records that represent one physical facility. It inserts association rows only — no
          transactions, hotels, monthly parkers, or configuration are moved or merged. Unlinking leaves all source rows intact.
        </p>
        <div className="bg-white rounded-lg border border-zinc-200 p-4 mb-4">
          <div className="flex flex-wrap gap-3 items-end">
            <div>
              <label className="block text-[11px] uppercase tracking-wide text-zinc-400 mb-1">Primary (GarageNet, no ParkingBase identity)</label>
              <select value={linkForm.primaryId} onChange={(e) => setLinkForm({ ...linkForm, primaryId: e.target.value })} className="text-sm border border-zinc-300 rounded px-2 py-1.5">
                <option value="">Select…</option>
                {garages.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.displayName}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] uppercase tracking-wide text-zinc-400 mb-1">Secondary (ParkingBase garage)</label>
              <select value={linkForm.secondaryId} onChange={(e) => setLinkForm({ ...linkForm, secondaryId: e.target.value })} className="text-sm border border-zinc-300 rounded px-2 py-1.5">
                <option value="">Select…</option>
                {garages.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.displayName}
                  </option>
                ))}
              </select>
            </div>
            <button onClick={submitLink} className="text-sm px-4 py-1.5 rounded bg-zinc-900 text-white hover:bg-zinc-700">
              Link
            </button>
          </div>
          {linkError && <p className="text-xs text-red-600 mt-2">{linkError}</p>}
        </div>

        <div className="bg-white rounded-lg border border-zinc-200 divide-y divide-zinc-100">
          {linkGroups.length === 0 && <div className="p-4 text-sm text-zinc-400">No linked garage groups.</div>}
          {linkGroups.map((group) => (
            <div key={group.primaryId} className="p-4">
              <div className="font-medium text-zinc-800">{group.primaryName} (primary)</div>
              <ul className="mt-2 space-y-1">
                {group.members.map((m: any) => (
                  <li key={m.id} className="flex items-center justify-between text-sm text-zinc-600 pl-4">
                    <span>↳ {m.name}</span>
                    <button onClick={() => unlink(m.id)} className="text-xs text-red-500 hover:text-red-700 underline">
                      Unlink
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

function labelFor(key: string) {
  return { totalSpaces: "Total Spaces", monthlySpaces: "Monthly Spaces", transientSpaces: "Transient Spaces", hotelSpaces: "Hotel Spaces" }[key] ?? key;
}
function humanize(key: string) {
  return key.replace(/Target$/, "").replace(/([A-Z])/g, " $1").trim();
}

function BudgetField({ label, value, onChange, small }: { label: string; value: string; onChange: (v: string) => void; small?: boolean }) {
  return (
    <div>
      <label className="block text-[10px] uppercase tracking-wide text-zinc-400 mb-1">{label}</label>
      <input value={value ?? ""} onChange={(e) => onChange(e.target.value)} className={`text-sm border border-zinc-300 rounded px-2 py-1 ${small ? "w-20" : "w-full"}`} />
    </div>
  );
}
