// Deposit Recap — section 5
import { getDb } from "../db";
import { resolveGarageScope } from "../garageLinks";
import { normalizeCardBrand } from "../transactions/sources/registry";

function monthBounds(month: string) {
  const [y, m] = month.split("-").map(Number);
  const start = `${month}-01`;
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const end = `${month}-${String(lastDay).padStart(2, "0")}`;
  return { start, end, lastDay };
}

export type DepositRow = {
  businessDate: string;
  ticketsTransient: number;
  ticketsMonthly: number;
  ticketsOnline: number;
  ticketsHotel: number;
  revenueTransient: string;
  revenueMonthly: string;
  revenueOnline: string;
  revenueHotel: string;
  revenueCollected: string;
  ccTotal: string;
  dailyCash: string;
  cumulativeCash: string;
  deposited: string;
  totalDepositDue: string;
  amountRemaining: string;
};

/** 5.1 Daily Revenue Query + 5.2 Running Cash Balance.
 *  balanceForward is always $0.00 (resets monthly, no carryover). */
export function getDepositRecap(garageId: string, month: string): DepositRow[] {
  const db = getDb();
  const { start, end, lastDay } = monthBounds(month);
  const scope = resolveGarageScope(garageId);
  const ph = scope.memberIds.map(() => "?").join(",");

  const rows = db
    .prepare(
      `SELECT business_date as d,
        SUM(CASE WHEN entry_type='transient_ticket' AND provider IS NULL AND is_void=0 THEN 1 ELSE 0 END) as ticketsTransient,
        SUM(CASE WHEN entry_type='monthly_ticket' AND is_void=0 THEN 1 ELSE 0 END) as ticketsMonthlyIngested,
        SUM(CASE WHEN entry_type='transient_ticket' AND provider IS NOT NULL AND is_void=0 THEN 1 ELSE 0 END) as ticketsOnline,
        SUM(CASE WHEN entry_type='charge_ticket' AND is_void=0 THEN 1 ELSE 0 END) as ticketsHotel,
        SUM(CASE WHEN entry_type='transient_ticket' AND provider IS NULL AND is_void=0 THEN CAST(total_amount as REAL) ELSE 0 END) as revenueTransient,
        SUM(CASE WHEN entry_type='monthly_ticket' AND is_void=0 THEN CAST(total_amount as REAL) ELSE 0 END) as revenueMonthlyIngested,
        SUM(CASE WHEN entry_type='transient_ticket' AND provider IS NOT NULL AND is_void=0 THEN CAST(COALESCE(reservation_value,total_amount) as REAL) ELSE 0 END) as revenueOnline,
        SUM(CASE WHEN entry_type='charge_ticket' AND is_void=0 THEN CAST(total_amount as REAL) ELSE 0 END) as revenueHotel,
        SUM(CASE WHEN is_void=0 THEN CAST(total_amount as REAL) ELSE 0 END) as revenueCollected,
        SUM(CASE WHEN is_void=0 AND (is_credit_card=1 OR is_charge=1) THEN CAST(total_amount as REAL) ELSE 0 END) as ccTotal
       FROM transactions_fact WHERE garage_id IN (${ph}) AND business_date BETWEEN ? AND ? GROUP BY business_date`
    )
    .all(...scope.memberIds, start, end) as any[];
  const byDate = new Map(rows.map((r) => [r.d, r]));

  const manualMonthly = db
    .prepare(
      `SELECT payment_bd_source as d, COUNT(*) as cnt, SUM(CAST(amount as REAL)) as amt FROM monthly_parker_payments
       WHERE garage_id IN (${ph}) AND payment_bd_source BETWEEN ? AND ? GROUP BY payment_bd_source`
    )
    .all(...scope.memberIds, start, end) as any[];
  const manualByDate = new Map(manualMonthly.map((r) => [r.d, r]));

  const deposits = db
    .prepare(
      `SELECT business_date as d, SUM(CAST(deposited_amount as REAL)) as amt FROM deposit_entries
       WHERE garage_id IN (${ph}) AND business_date BETWEEN ? AND ? GROUP BY business_date`
    )
    .all(...scope.memberIds, start, end) as any[];
  const depositsByDate = new Map(deposits.map((r) => [r.d, r.amt]));

  let cumulativeCash = 0;
  let cumulativeDeposited = 0;
  const out: DepositRow[] = [];
  for (let day = 1; day <= lastDay; day++) {
    const businessDate = `${month}-${String(day).padStart(2, "0")}`;
    const r = byDate.get(businessDate);
    const manual = manualByDate.get(businessDate);
    // Monthly-by-source is informational here (5.1 lists it as a revenue-by-source
    // column) and merges the manual ledger for display. But the cash-drawer math
    // (5.1 "Total revenue collected" / 5.2 running balance) is scoped to
    // transactions_fact only, per the report's own data source list — manual
    // monthly_parker_payments never move through the booth cash drawer, so they
    // must not inflate "cash owed" against deposit_entries.
    const monthlyRevenue = (r?.revenueMonthlyIngested ?? 0) + (manual?.amt ?? 0);
    const ticketsMonthly = (r?.ticketsMonthlyIngested ?? 0) + (manual?.cnt ?? 0);
    const revenueCollected = r?.revenueCollected ?? 0;
    const ccTotal = r?.ccTotal ?? 0;
    const dailyCash = revenueCollected - ccTotal;
    cumulativeCash += dailyCash;
    const deposited = depositsByDate.get(businessDate) ?? 0;
    cumulativeDeposited += deposited;
    const totalDepositDue = 0 + cumulativeCash; // balanceForward = 0.00, resets monthly
    const amountRemaining = totalDepositDue - cumulativeDeposited;

    out.push({
      businessDate,
      ticketsTransient: r?.ticketsTransient ?? 0,
      ticketsMonthly,
      ticketsOnline: r?.ticketsOnline ?? 0,
      ticketsHotel: r?.ticketsHotel ?? 0,
      revenueTransient: (r?.revenueTransient ?? 0).toFixed(2),
      revenueMonthly: monthlyRevenue.toFixed(2),
      revenueOnline: (r?.revenueOnline ?? 0).toFixed(2),
      revenueHotel: (r?.revenueHotel ?? 0).toFixed(2),
      revenueCollected: revenueCollected.toFixed(2),
      ccTotal: ccTotal.toFixed(2),
      dailyCash: dailyCash.toFixed(2),
      cumulativeCash: cumulativeCash.toFixed(2),
      deposited: deposited.toFixed(2),
      totalDepositDue: totalDepositDue.toFixed(2),
      amountRemaining: amountRemaining.toFixed(2),
    });
  }
  return out;
}

export type CcBreakdownRow = {
  businessDate: string;
  byLabel: Record<string, string>;
  dayTotal: string;
};

/** 5.3 Credit Card Breakdown: pivots CC/charge transactions by card brand/provider and date,
 *  plus column totals with percentage share of grand total tickets. */
export function getCcBreakdown(garageId: string, month: string) {
  const db = getDb();
  const { start, end, lastDay } = monthBounds(month);
  const scope = resolveGarageScope(garageId);
  const ph = scope.memberIds.map(() => "?").join(",");

  const rows = db
    .prepare(
      `SELECT business_date as d, is_credit_card as isCc, is_charge as isCharge, card_brand as cardBrand, provider,
              total_amount as amt
       FROM transactions_fact
       WHERE garage_id IN (${ph}) AND business_date BETWEEN ? AND ? AND is_void = 0
         AND (is_credit_card = 1 OR is_charge = 1)`
    )
    .all(...scope.memberIds, start, end) as any[];

  function labelFor(r: any): string {
    if (r.provider) return r.provider;
    if (r.isCc) return normalizeCardBrand(r.cardBrand);
    return "Charge Account";
  }

  const labels = new Set<string>();
  const byDate = new Map<string, Map<string, number>>();
  const columnTicketCounts = new Map<string, number>();
  let grandTotalTickets = 0;

  for (let day = 1; day <= lastDay; day++) {
    byDate.set(`${month}-${String(day).padStart(2, "0")}`, new Map());
  }

  for (const r of rows) {
    const label = labelFor(r);
    labels.add(label);
    const dayMap = byDate.get(r.d)!;
    dayMap.set(label, (dayMap.get(label) ?? 0) + parseFloat(r.amt));
    columnTicketCounts.set(label, (columnTicketCounts.get(label) ?? 0) + 1);
    grandTotalTickets += 1;
  }

  const sortedLabels = Array.from(labels).sort();
  const rowsOut: CcBreakdownRow[] = [];
  for (const [businessDate, dayMap] of byDate) {
    const byLabel: Record<string, string> = {};
    let dayTotal = 0;
    for (const l of sortedLabels) {
      const v = dayMap.get(l) ?? 0;
      byLabel[l] = v.toFixed(2);
      dayTotal += v;
    }
    rowsOut.push({ businessDate, byLabel, dayTotal: dayTotal.toFixed(2) });
  }

  const columnTotals = sortedLabels.map((l) => {
    const tickets = columnTicketCounts.get(l) ?? 0;
    return {
      label: l,
      tickets,
      amount: rowsOut.reduce((s, r) => s + parseFloat(r.byLabel[l]), 0).toFixed(2),
      percentage: grandTotalTickets > 0 ? ((tickets / grandTotalTickets) * 100).toFixed(2) : "0.00",
    };
  });

  return { labels: sortedLabels, rows: rowsOut, columnTotals, grandTotalTickets };
}
