// Extended Monthly Summary — section 4
import { getDb } from "../db";
import { getBudgetConfig, getGarage } from "../garages";
import { resolveGarageScope } from "../garageLinks";
import { aggregateMonthlyExpenses } from "../expenses";
import { subMoney } from "../money";

function monthBounds(month: string) {
  const [y, m] = month.split("-").map(Number);
  const start = `${month}-01`;
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const end = `${month}-${String(lastDay).padStart(2, "0")}`;
  return { start, end, lastDay };
}

type SourceKey = "online" | "hotel" | "transient" | "monthly";

export type RevenueBySource = Record<
  SourceKey,
  { tickets: number; grossRevenue: string; netRevenue: string }
>;

/** 4.1 Revenue by Ticket Source: for each of four sources, ticket count, gross revenue
 *  (total_amount, or reservation_value for online), and net revenue (gross minus tax and CC fees). */
export function getRevenueBySource(garageId: string, month: string): RevenueBySource {
  const db = getDb();
  const { start, end } = monthBounds(month);
  const scope = resolveGarageScope(garageId);
  const ph = scope.memberIds.map(() => "?").join(",");

  const row = db
    .prepare(
      `SELECT
        SUM(CASE WHEN entry_type='transient_ticket' AND provider IS NOT NULL AND is_void=0 THEN 1 ELSE 0 END) as onlineTickets,
        SUM(CASE WHEN entry_type='transient_ticket' AND provider IS NOT NULL AND is_void=0 THEN CAST(COALESCE(reservation_value,total_amount) as REAL) ELSE 0 END) as onlineGross,
        SUM(CASE WHEN entry_type='transient_ticket' AND provider IS NOT NULL AND is_void=0 THEN CAST(tax_amount as REAL)+CAST(cc_fee_amount as REAL) ELSE 0 END) as onlineDeductions,

        SUM(CASE WHEN entry_type='charge_ticket' AND is_void=0 THEN 1 ELSE 0 END) as hotelTickets,
        SUM(CASE WHEN entry_type='charge_ticket' AND is_void=0 THEN CAST(total_amount as REAL) ELSE 0 END) as hotelGross,
        SUM(CASE WHEN entry_type='charge_ticket' AND is_void=0 THEN CAST(tax_amount as REAL)+CAST(cc_fee_amount as REAL) ELSE 0 END) as hotelDeductions,

        SUM(CASE WHEN entry_type='transient_ticket' AND provider IS NULL AND is_void=0 THEN 1 ELSE 0 END) as transientTickets,
        SUM(CASE WHEN entry_type='transient_ticket' AND provider IS NULL AND is_void=0 THEN CAST(total_amount as REAL) ELSE 0 END) as transientGross,
        SUM(CASE WHEN entry_type='transient_ticket' AND provider IS NULL AND is_void=0 THEN CAST(tax_amount as REAL)+CAST(cc_fee_amount as REAL) ELSE 0 END) as transientDeductions,

        SUM(CASE WHEN entry_type='monthly_ticket' AND is_void=0 THEN 1 ELSE 0 END) as monthlyTicketsIngested,
        SUM(CASE WHEN entry_type='monthly_ticket' AND is_void=0 THEN CAST(total_amount as REAL) ELSE 0 END) as monthlyGrossIngested
      FROM transactions_fact WHERE garage_id IN (${ph}) AND business_date BETWEEN ? AND ?`
    )
    .get(...scope.memberIds, start, end) as any;

  const manualMonthly = db
    .prepare(
      `SELECT COUNT(*) as cnt, SUM(CAST(amount as REAL)) as amt FROM monthly_parker_payments
       WHERE garage_id IN (${ph}) AND payment_bd_source BETWEEN ? AND ?`
    )
    .get(...scope.memberIds, start, end) as any;

  const monthlyTickets = (row.monthlyTicketsIngested ?? 0) + (manualMonthly.cnt ?? 0);
  const monthlyGross = (row.monthlyGrossIngested ?? 0) + (manualMonthly.amt ?? 0);

  return {
    online: {
      tickets: row.onlineTickets ?? 0,
      grossRevenue: (row.onlineGross ?? 0).toFixed(2),
      netRevenue: ((row.onlineGross ?? 0) - (row.onlineDeductions ?? 0)).toFixed(2),
    },
    hotel: {
      tickets: row.hotelTickets ?? 0,
      grossRevenue: (row.hotelGross ?? 0).toFixed(2),
      netRevenue: ((row.hotelGross ?? 0) - (row.hotelDeductions ?? 0)).toFixed(2),
    },
    transient: {
      tickets: row.transientTickets ?? 0,
      grossRevenue: (row.transientGross ?? 0).toFixed(2),
      netRevenue: ((row.transientGross ?? 0) - (row.transientDeductions ?? 0)).toFixed(2),
    },
    monthly: {
      tickets: monthlyTickets,
      grossRevenue: monthlyGross.toFixed(2),
      netRevenue: monthlyGross.toFixed(2), // monthly tickets carry no tax/cc-fee deduction in this system
    },
  };
}

export type BudgetVariance = Partial<Record<SourceKey | "total", string | null>>;

/** 4.2 Budget Variance: variance = actualNetRevenue - budgetTarget, null if unconfigured. */
export function getBudgetVariance(garageId: string, month: string, bySource: RevenueBySource): BudgetVariance {
  const budget = getBudgetConfig(garageId, month);
  if (!budget) return { online: null, transient: null, monthly: null, hotel: null, total: null };
  const totalActual =
    parseFloat(bySource.online.netRevenue) +
    parseFloat(bySource.transient.netRevenue) +
    parseFloat(bySource.monthly.netRevenue) +
    parseFloat(bySource.hotel.netRevenue);
  const variance = (target: string | null, actual: string) => (target == null ? null : subMoney(actual, target));
  return {
    online: variance(budget.onlineTarget, bySource.online.netRevenue),
    transient: variance(budget.transientTarget, bySource.transient.netRevenue),
    monthly: variance(budget.monthlyTarget, bySource.monthly.netRevenue),
    hotel: variance(budget.hotelTarget, bySource.hotel.netRevenue),
    total: variance(budget.totalTarget, totalActual.toFixed(2)),
  };
}

export type RateComparison = Partial<
  Record<SourceKey, { actualGrossRate: string | null; actualNetRate: string | null; varianceGross: string | null; varianceNet: string | null }>
>;

/** 4.3 Average Rate Comparisons */
export function getRateComparisons(garageId: string, month: string, bySource: RevenueBySource): RateComparison {
  const budget = getBudgetConfig(garageId, month);
  const out: RateComparison = {};
  const sources: SourceKey[] = ["monthly", "transient", "online", "hotel"];
  const budgetGrossKey: Record<SourceKey, keyof NonNullable<ReturnType<typeof getBudgetConfig>>> = {
    online: "onlineGrossRateTarget",
    transient: "transientGrossRateTarget",
    monthly: "monthlyGrossRateTarget",
    hotel: "hotelGrossRateTarget",
  };
  const budgetNetKey: Record<SourceKey, keyof NonNullable<ReturnType<typeof getBudgetConfig>>> = {
    online: "onlineNetRateTarget",
    transient: "transientNetRateTarget",
    monthly: "monthlyNetRateTarget",
    hotel: "hotelNetRateTarget",
  };
  for (const s of sources) {
    const tickets = bySource[s].tickets;
    if (tickets === 0) {
      out[s] = { actualGrossRate: null, actualNetRate: null, varianceGross: null, varianceNet: null };
      continue;
    }
    const actualGrossRate = (parseFloat(bySource[s].grossRevenue) / tickets).toFixed(2);
    const actualNetRate = (parseFloat(bySource[s].netRevenue) / tickets).toFixed(2);
    const grossTarget = budget ? (budget as any)[budgetGrossKey[s]] : null;
    const netTarget = budget ? (budget as any)[budgetNetKey[s]] : null;
    out[s] = {
      actualGrossRate,
      actualNetRate,
      varianceGross: grossTarget != null ? subMoney(actualGrossRate, grossTarget) : null,
      varianceNet: netTarget != null ? subMoney(actualNetRate, netTarget) : null,
    };
  }
  return out;
}

export type WeekdayRow = {
  weekday: string;
  avgCars: string;
  avgCarsBySource: Record<SourceKey, string>;
  pctOfTotal: string;
  facilityUtilization: string | null;
  avgNetTicketByDay: string;
};

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** 4.4 Day-of-Week Traffic Patterns, using the Largest Remainder Method so
 *  weekday percentages sum to exactly 100%. */
export function getDayOfWeekPatterns(garageId: string, month: string): WeekdayRow[] {
  const db = getDb();
  const { start, end } = monthBounds(month);
  const scope = resolveGarageScope(garageId);
  const ph = scope.memberIds.map(() => "?").join(",");
  const garage = getGarage(garageId);

  const rows = db
    .prepare(
      `SELECT business_date as d,
        SUM(CASE WHEN is_void=0 THEN 1 ELSE 0 END) as total,
        SUM(CASE WHEN entry_type='transient_ticket' AND provider IS NULL AND is_void=0 THEN 1 ELSE 0 END) as transient,
        SUM(CASE WHEN entry_type='transient_ticket' AND provider IS NOT NULL AND is_void=0 THEN 1 ELSE 0 END) as online,
        SUM(CASE WHEN entry_type='charge_ticket' AND is_void=0 THEN 1 ELSE 0 END) as hotel,
        SUM(CASE WHEN entry_type='monthly_ticket' AND is_void=0 THEN 1 ELSE 0 END) as monthly,
        SUM(CASE WHEN is_void=0 THEN CAST(total_amount as REAL)-CAST(cc_fee_amount as REAL) ELSE 0 END) as netRevenue
       FROM transactions_fact WHERE garage_id IN (${ph}) AND business_date BETWEEN ? AND ? GROUP BY business_date`
    )
    .all(...scope.memberIds, start, end) as any[];

  const manualMonthly = db
    .prepare(
      `SELECT payment_bd_source as d, COUNT(*) as cnt, SUM(CAST(amount as REAL)) as amt FROM monthly_parker_payments
       WHERE garage_id IN (${ph}) AND payment_bd_source BETWEEN ? AND ? GROUP BY payment_bd_source`
    )
    .all(...scope.memberIds, start, end) as any[];
  const manualByDate = new Map(manualMonthly.map((r) => [r.d, r]));

  const buckets: Record<number, { count: number; days: number; bySource: Record<SourceKey, number>; netRevenue: number; ticketsForNet: number }> = {};
  for (let i = 0; i < 7; i++) buckets[i] = { count: 0, days: 0, bySource: { online: 0, hotel: 0, transient: 0, monthly: 0 }, netRevenue: 0, ticketsForNet: 0 };

  let grandTotal = 0;
  for (const r of rows) {
    const dow = new Date(r.d + "T00:00:00Z").getUTCDay();
    const manual = manualByDate.get(r.d);
    const monthlyTickets = (r.monthly ?? 0) + (manual?.cnt ?? 0);
    const monthlyRevenue = manual?.amt ?? 0; // ingested monthly already in netRevenue via total_amount-ccfee (0 fee)
    const total = (r.total ?? 0) + (manual?.cnt ?? 0);
    buckets[dow].count += total;
    buckets[dow].days += 1;
    buckets[dow].bySource.transient += r.transient ?? 0;
    buckets[dow].bySource.online += r.online ?? 0;
    buckets[dow].bySource.hotel += r.hotel ?? 0;
    buckets[dow].bySource.monthly += monthlyTickets;
    buckets[dow].netRevenue += (r.netRevenue ?? 0) + monthlyRevenue;
    buckets[dow].ticketsForNet += total;
    grandTotal += total;
  }

  // Largest Remainder Method for percentages summing to exactly 100.
  const raw = WEEKDAYS.map((_, i) => (grandTotal > 0 ? (buckets[i].count / grandTotal) * 100 : 0));
  const floors = raw.map((v) => Math.floor(v * 100) / 100);
  let remainder = Math.round((100 - floors.reduce((a, b) => a + b, 0)) * 100);
  const remainders = raw.map((v, i) => ({ i, frac: v * 100 - Math.floor(v * 100) })).sort((a, b) => b.frac - a.frac);
  const pct = [...floors];
  for (let k = 0; k < remainders.length && remainder > 0; k++) {
    pct[remainders[k].i] += 0.01;
    remainder -= 1;
  }

  return WEEKDAYS.map((name, i) => {
    const b = buckets[i];
    const avgCars = b.days > 0 ? b.count / b.days : 0;
    const facilityUtil = garage?.totalSpaces ? (avgCars / garage.totalSpaces) * 100 : null;
    return {
      weekday: name,
      avgCars: avgCars.toFixed(2),
      avgCarsBySource: {
        transient: b.days > 0 ? (b.bySource.transient / b.days).toFixed(2) : "0.00",
        online: b.days > 0 ? (b.bySource.online / b.days).toFixed(2) : "0.00",
        hotel: b.days > 0 ? (b.bySource.hotel / b.days).toFixed(2) : "0.00",
        monthly: b.days > 0 ? (b.bySource.monthly / b.days).toFixed(2) : "0.00",
      },
      pctOfTotal: pct[i].toFixed(2),
      facilityUtilization: facilityUtil !== null ? facilityUtil.toFixed(2) : null,
      avgNetTicketByDay: b.ticketsForNet > 0 ? (b.netRevenue / b.ticketsForNet).toFixed(2) : "0.00",
    };
  });
}

export function getExtendedSummary(garageId: string, month: string) {
  const bySource = getRevenueBySource(garageId, month);
  const budgetVariance = getBudgetVariance(garageId, month, bySource);
  const rateComparisons = getRateComparisons(garageId, month, bySource);
  const dayOfWeek = getDayOfWeekPatterns(garageId, month);
  const { start, end } = monthBounds(month);
  const expenses = aggregateMonthlyExpenses(garageId, start, end);

  const totalNetRevenue =
    parseFloat(bySource.online.netRevenue) +
    parseFloat(bySource.transient.netRevenue) +
    parseFloat(bySource.monthly.netRevenue) +
    parseFloat(bySource.hotel.netRevenue);
  const operatingProfit = expenses.totalExpenses != null ? subMoney(totalNetRevenue.toFixed(2), expenses.totalExpenses) : null;

  return { garageId, month, bySource, budgetVariance, rateComparisons, dayOfWeek, expenses, totalNetRevenue: totalNetRevenue.toFixed(2), operatingProfit };
}
