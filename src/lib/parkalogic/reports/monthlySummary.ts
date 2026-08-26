// Monthly Revenue & Expense Summary — section 3
import { getDb } from "../db";
import { addMoney, subMoney, divMoney, moneyToNumber } from "../money";
import { resolveGarageScope } from "../garageLinks";
import { aggregateMonthlyExpenses, getMonthExpenses } from "../expenses";
import { ONLINE_PROVIDERS } from "../transactions/sources/registry";

function monthBounds(month: string) {
  const [y, m] = month.split("-").map(Number);
  const start = `${month}-01`;
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const end = `${month}-${String(lastDay).padStart(2, "0")}`;
  return { start, end, lastDay };
}

/** 3.6 Monthly Parker Revenue Merge — merges the manual CRM ledger with ingested
 *  monthly_ticket facts by payment_bd_source on a cash basis, so each date's
 *  monthly contribution is counted exactly once. */
function getMergedMonthlyRevenueByDate(memberIds: string[], start: string, end: string): Map<string, number> {
  const db = getDb();
  const ph = memberIds.map(() => "?").join(",");
  const manual = db
    .prepare(
      `SELECT payment_bd_source as d, SUM(CAST(amount as REAL)) as amt
       FROM monthly_parker_payments WHERE garage_id IN (${ph}) AND payment_bd_source BETWEEN ? AND ?
       GROUP BY payment_bd_source`
    )
    .all(...memberIds, start, end) as any[];
  const ingested = db
    .prepare(
      `SELECT payment_bd_source as d, SUM(CAST(total_amount as REAL)) as amt
       FROM transactions_fact WHERE garage_id IN (${ph}) AND payment_bd_source BETWEEN ? AND ?
         AND entry_type = 'monthly_ticket' AND is_void = 0
       GROUP BY payment_bd_source`
    )
    .all(...memberIds, start, end) as any[];
  const merged = new Map<string, number>();
  for (const r of [...manual, ...ingested]) {
    merged.set(r.d, (merged.get(r.d) ?? 0) + (r.amt ?? 0));
  }
  return merged;
}

export type MonthlySummary = {
  garageId: string;
  month: string;
  daysWithData: number;
  grossRevenue: string;
  netRevenue: string;
  cashRevenue: string;
  ccRevenue: string;
  chargeRevenue: string;
  tax: string;
  ccFees: string;
  tips: string;
  revenueBySource: {
    walkupTransient: string;
    online: string;
    hotel: string;
    monthly: string;
  };
  expenses: {
    payrollTotal: string | null;
    payrollHours: number | null;
    weightedAvgRate: string | null;
    operatingExpenses: string | null;
    totalExpenses: string | null;
  };
  ticketsPaid: number;
  avgNetTicket: string;
  operatingProfit: string | null;
};

export function getMonthlySummary(garageId: string, month: string): MonthlySummary {
  const db = getDb();
  const { start, end } = monthBounds(month);
  const scope = resolveGarageScope(garageId);
  const ph = scope.memberIds.map(() => "?").join(",");

  // 3.1 Revenue aggregation over transactions_fact (not the precomputed rollup) for freshest data.
  const agg = db
    .prepare(
      `SELECT
        COUNT(DISTINCT business_date) as daysWithData,
        SUM(CASE WHEN is_void=0 THEN CAST(total_amount as REAL) ELSE 0 END) as grossRevenue,
        SUM(CASE WHEN is_void=0 THEN CAST(tax_amount as REAL) ELSE 0 END) as taxTotal,
        SUM(CASE WHEN is_void=0 AND is_cash=1 THEN CAST(total_amount as REAL) ELSE 0 END) as cashRevenue,
        SUM(CASE WHEN is_void=0 AND is_credit_card=1 THEN CAST(total_amount as REAL) ELSE 0 END) as ccRevenue,
        SUM(CASE WHEN is_void=0 AND is_charge=1 THEN CAST(total_amount as REAL) ELSE 0 END) as chargeRevenue,
        SUM(CASE WHEN is_void=0 THEN CAST(cc_fee_amount as REAL) ELSE 0 END) as ccFees,
        SUM(CASE WHEN is_void=0 THEN CAST(tip_amount as REAL) ELSE 0 END) as tips,
        SUM(CASE WHEN is_void=0 AND is_paid=1 THEN 1 ELSE 0 END) as ticketsPaid
      FROM transactions_fact WHERE garage_id IN (${ph}) AND business_date BETWEEN ? AND ?
        AND entry_type != 'monthly_ticket'`
    )
    .get(...scope.memberIds, start, end) as any;

  const merged = getMergedMonthlyRevenueByDate(scope.memberIds, start, end);
  const monthlyRevenueTotal = Array.from(merged.values()).reduce((a, b) => a + b, 0);
  const monthlyTicketCount = db
    .prepare(
      `SELECT COUNT(*) c FROM monthly_parker_payments WHERE garage_id IN (${ph}) AND payment_bd_source BETWEEN ? AND ?`
    )
    .get(...scope.memberIds, start, end) as any;
  const monthlyTicketCountIngested = db
    .prepare(
      `SELECT COUNT(*) c FROM transactions_fact WHERE garage_id IN (${ph}) AND payment_bd_source BETWEEN ? AND ?
       AND entry_type = 'monthly_ticket' AND is_void = 0`
    )
    .get(...scope.memberIds, start, end) as any;

  const grossRevenue = (agg.grossRevenue ?? 0) + monthlyRevenueTotal;
  const taxTotal = agg.taxTotal ?? 0;
  const netRevenue = grossRevenue - taxTotal; // 3.4 headline net = gross - parking tax
  const ticketsPaid = (agg.ticketsPaid ?? 0) + monthlyTicketCount.c + monthlyTicketCountIngested.c;

  // 3.2 Revenue by source
  const bySourceRaw = db
    .prepare(
      `SELECT
        SUM(CASE WHEN entry_type='transient_ticket' AND provider IS NULL AND is_void=0 THEN CAST(total_amount as REAL) ELSE 0 END) as walkup,
        SUM(CASE WHEN entry_type='transient_ticket' AND provider IS NOT NULL AND is_void=0 THEN CAST(COALESCE(reservation_value, total_amount) as REAL) ELSE 0 END) as online,
        SUM(CASE WHEN entry_type='charge_ticket' AND is_void=0 THEN CAST(total_amount as REAL) ELSE 0 END) as hotel
      FROM transactions_fact WHERE garage_id IN (${ph}) AND business_date BETWEEN ? AND ?`
    )
    .get(...scope.memberIds, start, end) as any;

  const expenses = aggregateMonthlyExpenses(garageId, start, end);
  const avgNetTicket = ticketsPaid > 0 ? divMoney(netRevenue.toFixed(2), ticketsPaid) : "0.00";
  const operatingProfit =
    expenses.totalExpenses !== null ? subMoney(netRevenue.toFixed(2), expenses.totalExpenses) : null;

  return {
    garageId,
    month,
    daysWithData: agg.daysWithData ?? 0,
    grossRevenue: grossRevenue.toFixed(2),
    netRevenue: netRevenue.toFixed(2),
    cashRevenue: (agg.cashRevenue ?? 0).toFixed(2),
    ccRevenue: (agg.ccRevenue ?? 0).toFixed(2),
    chargeRevenue: (agg.chargeRevenue ?? 0).toFixed(2),
    tax: taxTotal.toFixed(2),
    ccFees: (agg.ccFees ?? 0).toFixed(2),
    tips: (agg.tips ?? 0).toFixed(2),
    revenueBySource: {
      walkupTransient: (bySourceRaw.walkup ?? 0).toFixed(2),
      online: (bySourceRaw.online ?? 0).toFixed(2),
      hotel: (bySourceRaw.hotel ?? 0).toFixed(2),
      monthly: monthlyRevenueTotal.toFixed(2),
    },
    expenses,
    ticketsPaid,
    avgNetTicket,
    operatingProfit,
  };
}

export type DailyBreakdownRow = {
  businessDate: string;
  ticketsTransient: number;
  ticketsWalkup: number;
  ticketsOnline: number;
  ticketsHotel: number;
  ticketsMonthly: number;
  revenueTotal: string;
  revenueNet: string;
  revenueTransient: string;
  revenueOnline: string;
  revenueHotel: string;
  revenueMonthly: string;
  ccFeeAmount: string;
  avgNetTicket: string;
  payrollExpense: string | null;
  operatingExpense: string | null;
};

/** 3.5 Daily Breakdown Grid: per-day granularity for the month. */
export function getDailyBreakdown(garageId: string, month: string): DailyBreakdownRow[] {
  const db = getDb();
  const { start, end, lastDay } = monthBounds(month);
  const scope = resolveGarageScope(garageId);
  const ph = scope.memberIds.map(() => "?").join(",");

  const rows = db
    .prepare(
      `SELECT business_date as d,
        SUM(CASE WHEN entry_type='transient_ticket' AND is_void=0 THEN 1 ELSE 0 END) as ticketsTransient,
        SUM(CASE WHEN entry_type='transient_ticket' AND provider IS NULL AND is_void=0 THEN 1 ELSE 0 END) as ticketsWalkup,
        SUM(CASE WHEN entry_type='transient_ticket' AND provider IS NOT NULL AND is_void=0 THEN 1 ELSE 0 END) as ticketsOnline,
        SUM(CASE WHEN entry_type='charge_ticket' AND is_void=0 THEN 1 ELSE 0 END) as ticketsHotel,
        SUM(CASE WHEN entry_type='monthly_ticket' AND is_void=0 THEN 1 ELSE 0 END) as ticketsMonthlyIngested,
        SUM(CASE WHEN is_void=0 THEN CAST(total_amount as REAL) ELSE 0 END) as revenueTotal,
        SUM(CASE WHEN is_void=0 THEN CAST(cc_fee_amount as REAL) ELSE 0 END) as ccFeeAmount,
        SUM(CASE WHEN entry_type='transient_ticket' AND provider IS NULL AND is_void=0 THEN CAST(total_amount as REAL) ELSE 0 END) as revenueTransient,
        SUM(CASE WHEN entry_type='transient_ticket' AND provider IS NOT NULL AND is_void=0 THEN CAST(COALESCE(reservation_value,total_amount) as REAL) ELSE 0 END) as revenueOnline,
        SUM(CASE WHEN entry_type='charge_ticket' AND is_void=0 THEN CAST(total_amount as REAL) ELSE 0 END) as revenueHotel,
        SUM(CASE WHEN entry_type='monthly_ticket' AND is_void=0 THEN CAST(total_amount as REAL) ELSE 0 END) as revenueMonthlyIngested
       FROM transactions_fact WHERE garage_id IN (${ph}) AND business_date BETWEEN ? AND ?
       GROUP BY business_date`
    )
    .all(...scope.memberIds, start, end) as any[];
  const byDate = new Map(rows.map((r) => [r.d, r]));

  const manualMonthly = db
    .prepare(
      `SELECT payment_bd_source as d, COUNT(*) as cnt, SUM(CAST(amount as REAL)) as amt
       FROM monthly_parker_payments WHERE garage_id IN (${ph}) AND payment_bd_source BETWEEN ? AND ? GROUP BY payment_bd_source`
    )
    .all(...scope.memberIds, start, end) as any[];
  const manualByDate = new Map(manualMonthly.map((r) => [r.d, r]));

  const expenses = new Map(getMonthExpenses(garageId, start, end).map((e) => [e.businessDate, e]));

  const out: DailyBreakdownRow[] = [];
  const [y, m] = month.split("-").map(Number);
  for (let day = 1; day <= lastDay; day++) {
    const businessDate = `${month}-${String(day).padStart(2, "0")}`;
    const r = byDate.get(businessDate);
    const manual = manualByDate.get(businessDate);
    const monthlyRevenue = (r?.revenueMonthlyIngested ?? 0) + (manual?.amt ?? 0);
    const monthlyTickets = (r?.ticketsMonthlyIngested ?? 0) + (manual?.cnt ?? 0);
    const revenueTotal = (r?.revenueTotal ?? 0) + (manual?.amt ?? 0);
    const revenueNet = revenueTotal - (r?.ccFeeAmount ?? 0);
    const denom = (r?.ticketsTransient ?? 0) + monthlyTickets;
    const exp = expenses.get(businessDate);
    out.push({
      businessDate,
      ticketsTransient: r?.ticketsTransient ?? 0,
      ticketsWalkup: r?.ticketsWalkup ?? 0,
      ticketsOnline: r?.ticketsOnline ?? 0,
      ticketsHotel: r?.ticketsHotel ?? 0,
      ticketsMonthly: monthlyTickets,
      revenueTotal: revenueTotal.toFixed(2),
      revenueNet: revenueNet.toFixed(2),
      revenueTransient: (r?.revenueTransient ?? 0).toFixed(2),
      revenueOnline: (r?.revenueOnline ?? 0).toFixed(2),
      revenueHotel: (r?.revenueHotel ?? 0).toFixed(2),
      revenueMonthly: monthlyRevenue.toFixed(2),
      ccFeeAmount: (r?.ccFeeAmount ?? 0).toFixed(2),
      avgNetTicket: denom > 0 ? (revenueNet / denom).toFixed(2) : "0.00",
      payrollExpense: exp?.payrollTotal ?? null,
      operatingExpense: exp?.operatingExpenses ?? null,
    });
  }
  return out;
}
