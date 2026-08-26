// Occupancy Report — section 6
import { getDb } from "../db";
import { getGarage } from "../garages";
import { toLocal } from "../tz";
import { resolveGarageScope } from "../garageLinks";

function monthBounds(month: string) {
  const [y, m] = month.split("-").map(Number);
  const start = `${month}-01`;
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const end = `${month}-${String(lastDay).padStart(2, "0")}`;
  return { start, end, lastDay };
}

export type OccupancySlot = {
  businessDate: string;
  hourLabel: string; // e.g. "06:00"
  slotStartLocal: Date;
  transientCount: number;
  monthlyCount: number;
  totalCount: number;
  occupancyPct: string | null;
};

type TxRow = {
  entryLocal: Date | null;
  exitLocal: Date | null;
  category: "transient" | "monthly" | null;
};

/** 6.1 Hourly Time Slots: generate_series equivalent, one-hour slots from 6:00 AM
 *  on the first day through 5:59 AM the day after the last business date, in the
 *  garage's configured timezone. Business Day Convention: hours before 6 AM
 *  belong to the previous calendar day's business date. */
export function getOccupancyReport(garageId: string, month: string): OccupancySlot[] {
  const db = getDb();
  const garage = getGarage(garageId);
  if (!garage) throw new Error("Garage not found");
  const { start, end, lastDay } = monthBounds(month);
  const scope = resolveGarageScope(garageId);
  const ph = scope.memberIds.map(() => "?").join(",");

  // Pull a slightly wider window so entries/exits spanning midnight are captured.
  const [y, m] = month.split("-").map(Number);
  const windowStart = `${y}-${String(m).padStart(2, "0")}-01`;
  const nextMonthDate = new Date(Date.UTC(y, m, 2));
  const windowEnd = `${nextMonthDate.getUTCFullYear()}-${String(nextMonthDate.getUTCMonth() + 1).padStart(2, "0")}-${String(nextMonthDate.getUTCDate()).padStart(2, "0")}`;

  const rows = db
    .prepare(
      `SELECT entry_type as entryType, entry_timestamp_utc as entryUtc, exit_timestamp_utc as exitUtc,
              payment_timestamp_utc as paymentUtc, entry_date as entryDate, exit_date as exitDate, payment_date as paymentDate
       FROM transactions_fact
       WHERE garage_id IN (${ph}) AND business_date BETWEEN ? AND ? AND is_void = 0`
    )
    .all(...scope.memberIds, windowStart, windowEnd) as any[];

  const TRANSIENT_TYPES = new Set(["transient_ticket", "misc_ticket", "charge_ticket"]);
  const MONTHLY_TYPES = new Set(["monthly_ticket", "misc_account", "monthly_replacement"]);

  const parsed: TxRow[] = rows.map((r) => {
    const entryLocal = r.entryUtc
      ? toLocal(new Date(r.entryUtc), garage.timezone)
      : r.entryDate
      ? toLocal(new Date(r.entryDate + "T12:00:00Z"), garage.timezone)
      : null;
    const exitLocal = r.exitUtc
      ? toLocal(new Date(r.exitUtc), garage.timezone)
      : r.exitDate
      ? toLocal(new Date(r.exitDate + "T12:00:00Z"), garage.timezone)
      : r.paymentUtc
      ? toLocal(new Date(r.paymentUtc), garage.timezone)
      : r.paymentDate
      ? toLocal(new Date(r.paymentDate + "T12:00:00Z"), garage.timezone)
      : null;
    const category = TRANSIENT_TYPES.has(r.entryType) ? "transient" : MONTHLY_TYPES.has(r.entryType) ? "monthly" : null;
    return { entryLocal, exitLocal, category };
  });

  // Build slots: 6 AM day1 -> 5:59 AM day (lastDay+1), local time.
  const firstSlotStart = new Date(Date.UTC(y, m - 1, 1, 6, 0, 0));
  const totalHours = lastDay * 24;
  const slots: OccupancySlot[] = [];

  // Sweep-line: sort by entry time, maintain a small "active" window instead of
  // rescanning every transaction for every hour slot (O(n log n + n) vs O(n * hours)).
  type ValidTxRow = { entryLocal: Date; exitLocal: Date; category: "transient" | "monthly" };
  const valid = parsed.filter((r): r is ValidTxRow => !!r.entryLocal && !!r.exitLocal && !!r.category) as ValidTxRow[];
  valid.sort((a, b) => a.entryLocal.getTime() - b.entryLocal.getTime());
  let addPtr = 0;
  let active: ValidTxRow[] = [];

  for (let h = 0; h < totalHours; h++) {
    const slotStartLocal = new Date(firstSlotStart.getTime() + h * 3600 * 1000);
    const slotEndLocal = new Date(slotStartLocal.getTime() + 3600 * 1000);

    while (addPtr < valid.length && valid[addPtr].entryLocal < slotEndLocal) {
      active.push(valid[addPtr]);
      addPtr++;
    }
    active = active.filter((r) => r.exitLocal >= slotStartLocal);

    let transientCount = 0;
    let monthlyCount = 0;
    for (const r of active) {
      if (r.entryLocal < slotEndLocal) {
        if (r.category === "transient") transientCount++;
        else monthlyCount++;
      }
    }
    const totalCount = transientCount + monthlyCount;
    if (totalCount === 0) continue; // hours with zero vehicles present are excluded

    // Business date: if hour < 6am local, attribute to previous calendar day.
    const hourOfDay = slotStartLocal.getUTCHours();
    const bizDate = new Date(slotStartLocal);
    if (hourOfDay < 6) bizDate.setUTCDate(bizDate.getUTCDate() - 1);
    const businessDate = `${bizDate.getUTCFullYear()}-${String(bizDate.getUTCMonth() + 1).padStart(2, "0")}-${String(bizDate.getUTCDate()).padStart(2, "0")}`;
    if (businessDate < start || businessDate > end) continue;

    const occupancyPct = garage.totalSpaces ? ((totalCount / garage.totalSpaces) * 100).toFixed(1) : null;

    slots.push({
      businessDate,
      hourLabel: `${String(slotStartLocal.getUTCHours()).padStart(2, "0")}:00`,
      slotStartLocal,
      transientCount,
      monthlyCount,
      totalCount,
      occupancyPct,
    });
  }

  return slots;
}

/** Pivot into a date x hour matrix for the UI (24 columns 06:00..05:00). */
export function pivotOccupancy(slots: OccupancySlot[]) {
  const hourOrder = Array.from({ length: 24 }, (_, i) => String((i + 6) % 24).padStart(2, "0") + ":00");
  const byDate = new Map<string, Map<string, OccupancySlot>>();
  for (const s of slots) {
    if (!byDate.has(s.businessDate)) byDate.set(s.businessDate, new Map());
    byDate.get(s.businessDate)!.set(s.hourLabel, s);
  }
  const dates = Array.from(byDate.keys()).sort();
  return {
    hourOrder,
    dates: dates.map((d) => ({
      businessDate: d,
      cells: hourOrder.map((h) => byDate.get(d)?.get(h) ?? null),
    })),
  };
}
