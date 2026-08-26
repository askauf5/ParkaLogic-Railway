// Transient Breakdown Report — section 10
import { getDb } from "../db";
import { resolveGarageScope } from "../garageLinks";

function monthBounds(month: string) {
  const [y, m] = month.split("-").map(Number);
  const start = `${month}-01`;
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const end = `${month}-${String(lastDay).padStart(2, "0")}`;
  return { start, end, lastDay };
}

export type RateSummaryRow = {
  label: string; // discount_name, or online provider kept separate from walk-up equivalent
  isOnline: boolean;
  tickets: number;
  grossRevenue: string;
  netRevenue: string;
  avgStayHours: string | null;
  avgPricePerHour: string | null;
};

/** 10.1 Rate & Duration Summary. Rate rows group by normalized discount_name and
 *  keep online-provider rates separate from equivalent walk-up labels.
 *  Gross uses reservation_value when non-zero, else total_amount. Net subtracts tax + cc_fee. */
export function getRateDurationSummary(garageId: string, month: string): RateSummaryRow[] {
  const db = getDb();
  const { start, end } = monthBounds(month);
  const scope = resolveGarageScope(garageId);
  const ph = scope.memberIds.map(() => "?").join(",");

  const rows = db
    .prepare(
      `SELECT discount_name as discountName, provider,
              COUNT(*) as tickets,
              SUM(CASE WHEN CAST(COALESCE(reservation_value,0) as REAL) != 0 THEN CAST(reservation_value as REAL) ELSE CAST(total_amount as REAL) END) as grossRevenue,
              SUM(CAST(tax_amount as REAL)) as tax,
              SUM(CAST(cc_fee_amount as REAL)) as ccFee,
              SUM(CASE WHEN entry_timestamp_utc IS NOT NULL AND exit_timestamp_utc IS NOT NULL AND exit_timestamp_utc > entry_timestamp_utc
                   THEN (julianday(exit_timestamp_utc) - julianday(entry_timestamp_utc)) * 24 ELSE 0 END) as validDurationHours,
              SUM(CASE WHEN entry_timestamp_utc IS NOT NULL AND exit_timestamp_utc IS NOT NULL AND exit_timestamp_utc > entry_timestamp_utc
                   THEN 1 ELSE 0 END) as validDurationTickets,
              SUM(CASE WHEN entry_timestamp_utc IS NOT NULL AND exit_timestamp_utc IS NOT NULL AND exit_timestamp_utc > entry_timestamp_utc
                   THEN (CASE WHEN CAST(COALESCE(reservation_value,0) as REAL) != 0 THEN CAST(reservation_value as REAL) ELSE CAST(total_amount as REAL) END)
                   ELSE 0 END) as validDurationGross
       FROM transactions_fact
       WHERE garage_id IN (${ph}) AND business_date BETWEEN ? AND ?
         AND entry_type = 'transient_ticket' AND is_void = 0
       GROUP BY discount_name, provider IS NOT NULL
       ORDER BY grossRevenue DESC`
    )
    .all(...scope.memberIds, start, end) as any[];

  return rows.map((r) => ({
    label: r.provider ? `${r.discountName ?? "Unspecified"} (Online)` : r.discountName ?? "Unspecified",
    isOnline: !!r.provider,
    tickets: r.tickets,
    grossRevenue: (r.grossRevenue ?? 0).toFixed(2),
    netRevenue: ((r.grossRevenue ?? 0) - (r.tax ?? 0) - (r.ccFee ?? 0)).toFixed(2),
    avgStayHours: r.validDurationTickets > 0 ? (r.validDurationHours / r.validDurationTickets).toFixed(2) : null,
    avgPricePerHour: r.validDurationHours > 0 ? (r.validDurationGross / r.validDurationHours).toFixed(2) : null,
  }));
}

export type DailyGridRow = { businessDate: string; byRate: Record<string, number>; total: number };

/** 10.2 Daily grid: every calendar date in the month, including zero-activity dates,
 *  with ticket counts by normalized rate category. */
export function getDailyRateGrid(garageId: string, month: string) {
  const db = getDb();
  const { start, end, lastDay } = monthBounds(month);
  const scope = resolveGarageScope(garageId);
  const ph = scope.memberIds.map(() => "?").join(",");

  const rows = db
    .prepare(
      `SELECT business_date as d, discount_name as discountName, provider, COUNT(*) as cnt
       FROM transactions_fact
       WHERE garage_id IN (${ph}) AND business_date BETWEEN ? AND ?
         AND entry_type = 'transient_ticket' AND is_void = 0
       GROUP BY business_date, discount_name, provider IS NOT NULL`
    )
    .all(...scope.memberIds, start, end) as any[];

  const rateLabels = Array.from(
    new Set(rows.map((r) => (r.provider ? `${r.discountName ?? "Unspecified"} (Online)` : r.discountName ?? "Unspecified")))
  ).sort();

  const byDate = new Map<string, Record<string, number>>();
  for (const r of rows) {
    const label = r.provider ? `${r.discountName ?? "Unspecified"} (Online)` : r.discountName ?? "Unspecified";
    if (!byDate.has(r.d)) byDate.set(r.d, {});
    byDate.get(r.d)![label] = (byDate.get(r.d)![label] ?? 0) + r.cnt;
  }

  const grid: DailyGridRow[] = [];
  for (let day = 1; day <= lastDay; day++) {
    const businessDate = `${month}-${String(day).padStart(2, "0")}`;
    const byRate = byDate.get(businessDate) ?? {};
    const total = Object.values(byRate).reduce((a, b) => a + b, 0);
    grid.push({ businessDate, byRate, total });
  }
  return { rateLabels, grid };
}

/** Weekday averages: divide monthly totals by the number of times that weekday occurs in the month. */
export function getWeekdayAverages(garageId: string, month: string) {
  const { grid } = getDailyRateGrid(garageId, month);
  const totals = new Array(7).fill(0);
  const counts = new Array(7).fill(0);
  for (const row of grid) {
    const dow = new Date(row.businessDate + "T00:00:00Z").getUTCDay();
    totals[dow] += row.total;
    counts[dow] += 1;
  }
  const names = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  return names.map((name, i) => ({ weekday: name, avgTickets: counts[i] > 0 ? (totals[i] / counts[i]).toFixed(2) : "0.00" }));
}

/** 10.2 Two 24-hour rollups: garage-local entry hour and payment hour.
 *  Rows missing the relevant timestamp are excluded from that hourly slice. */
export function getHourlyRollups(garageId: string, month: string) {
  const db = getDb();
  const { start, end } = monthBounds(month);
  const scope = resolveGarageScope(garageId);
  const ph = scope.memberIds.map(() => "?").join(",");

  const entryHourRows = db
    .prepare(
      `SELECT CAST(strftime('%H', entry_timestamp_utc) as INTEGER) as hour, COUNT(*) as cnt
       FROM transactions_fact
       WHERE garage_id IN (${ph}) AND business_date BETWEEN ? AND ?
         AND entry_type = 'transient_ticket' AND is_void = 0 AND entry_timestamp_utc IS NOT NULL
       GROUP BY hour`
    )
    .all(...scope.memberIds, start, end) as any[];

  const paymentHourRows = db
    .prepare(
      `SELECT CAST(strftime('%H', payment_timestamp_utc) as INTEGER) as hour, COUNT(*) as cnt
       FROM transactions_fact
       WHERE garage_id IN (${ph}) AND business_date BETWEEN ? AND ?
         AND entry_type = 'transient_ticket' AND is_void = 0 AND payment_timestamp_utc IS NOT NULL
       GROUP BY hour`
    )
    .all(...scope.memberIds, start, end) as any[];

  const entryByHour = new Array(24).fill(0);
  for (const r of entryHourRows) entryByHour[r.hour] = r.cnt;
  const paymentByHour = new Array(24).fill(0);
  for (const r of paymentHourRows) paymentByHour[r.hour] = r.cnt;

  return { entryByHour, paymentByHour };
}
