// Shift Report (Daily Summary) — section 2
import { getDb } from "../db";
import { addMoney, subMoney } from "../money";
import { resolveGarageScope } from "../garageLinks";
import { normalizeCardBrand } from "../transactions/sources/registry";

export type ShiftRow = {
  garageId: string;
  garageName: string;
  businessDate: string;
  ticketsActivity: number;
  ticketsPaid: number;
  ticketsVoid: number;
  ticketsZero: number;
  ticketsNoCharge: number;
  ticketsTransient: number;
  ticketsMonthly: number;
  ticketsMisc: number;
  grossRevenue: string;
  netRevenue: string;
  grossCash: string;
  grossCc: string;
  grossCharge: string;
  taxTotal: string;
  ccFeeTotal: string;
  tipsTotal: string;
  businessRulesVersion: number;
};

/** 2.1 Data Source: reads shift_report_daily joined to garages, filtered by date range
 *  and optionally garage IDs. Sort: business date asc, then garage name asc.
 *  For a linked-group garage, member rows are aggregated under the primary's identity (section 9.3). */
export function getShiftReport(opts: { garageIds?: string[]; startDate: string; endDate: string }): ShiftRow[] {
  const db = getDb();

  // Expand requested garage IDs to their full linked scopes, but remember which
  // primary each member belongs to so we can re-aggregate.
  const allGarages = db.prepare(`SELECT id, display_name FROM garages`).all() as { id: string; display_name: string }[];
  const nameById = new Map(allGarages.map((g) => [g.id, g.display_name]));

  const targetIds = opts.garageIds && opts.garageIds.length > 0 ? opts.garageIds : allGarages.map((g) => g.id);

  // Map each requested target to its resolved scope (dedupe by primary).
  const scopesByPrimary = new Map<string, string[]>();
  for (const id of targetIds) {
    const scope = resolveGarageScope(id);
    scopesByPrimary.set(scope.primaryId, scope.memberIds);
  }

  const placeholders = allGarages.map(() => "?").join(",");
  const rawRows = db
    .prepare(
      `SELECT * FROM shift_report_daily WHERE business_date BETWEEN ? AND ? AND garage_id IN (${placeholders})`
    )
    .all(opts.startDate, opts.endDate, ...allGarages.map((g) => g.id)) as any[];

  // Bucket raw rows by (primary, date)
  const memberToPrimary = new Map<string, string>();
  for (const [primary, members] of scopesByPrimary) {
    for (const m of members) memberToPrimary.set(m, primary);
  }

  const bucket = new Map<string, ShiftRow>();
  for (const r of rawRows) {
    const primary = memberToPrimary.get(r.garage_id);
    if (!primary) continue; // not in requested scope
    const key = `${primary}|${r.business_date}`;
    const existing = bucket.get(key);
    if (!existing) {
      bucket.set(key, {
        garageId: primary,
        garageName: nameById.get(primary) ?? primary,
        businessDate: r.business_date,
        ticketsActivity: r.tickets_activity,
        ticketsPaid: r.tickets_paid,
        ticketsVoid: r.tickets_void,
        ticketsZero: r.tickets_zero,
        ticketsNoCharge: r.tickets_no_charge,
        ticketsTransient: r.tickets_transient,
        ticketsMonthly: r.tickets_monthly,
        ticketsMisc: r.tickets_misc,
        grossRevenue: r.gross_revenue,
        netRevenue: r.net_revenue,
        grossCash: r.gross_cash,
        grossCc: r.gross_cc,
        grossCharge: r.gross_charge,
        taxTotal: r.tax_total,
        ccFeeTotal: r.cc_fee_total,
        tipsTotal: r.tips_total,
        businessRulesVersion: r.business_rules_version,
      });
    } else {
      existing.ticketsActivity += r.tickets_activity;
      existing.ticketsPaid += r.tickets_paid;
      existing.ticketsVoid += r.tickets_void;
      existing.ticketsZero += r.tickets_zero;
      existing.ticketsNoCharge += r.tickets_no_charge;
      existing.ticketsTransient += r.tickets_transient;
      existing.ticketsMonthly += r.tickets_monthly;
      existing.ticketsMisc += r.tickets_misc;
      existing.grossRevenue = addMoney(existing.grossRevenue, r.gross_revenue);
      existing.netRevenue = addMoney(existing.netRevenue, r.net_revenue);
      existing.grossCash = addMoney(existing.grossCash, r.gross_cash);
      existing.grossCc = addMoney(existing.grossCc, r.gross_cc);
      existing.grossCharge = addMoney(existing.grossCharge, r.gross_charge);
      existing.taxTotal = addMoney(existing.taxTotal, r.tax_total);
      existing.ccFeeTotal = addMoney(existing.ccFeeTotal, r.cc_fee_total);
      existing.tipsTotal = addMoney(existing.tipsTotal, r.tips_total);
    }
  }

  return Array.from(bucket.values()).sort(
    (a, b) => a.businessDate.localeCompare(b.businessDate) || a.garageName.localeCompare(b.garageName)
  );
}

/** 2.4 Grand Totals: reduces all rows in-memory. Integer fields use standard addition.
 *  Dollar fields use safe decimal addition. */
export function getGrandTotals(rows: ShiftRow[]) {
  return rows.reduce(
    (acc, r) => ({
      ticketsActivity: acc.ticketsActivity + r.ticketsActivity,
      ticketsPaid: acc.ticketsPaid + r.ticketsPaid,
      ticketsVoid: acc.ticketsVoid + r.ticketsVoid,
      ticketsZero: acc.ticketsZero + r.ticketsZero,
      ticketsNoCharge: acc.ticketsNoCharge + r.ticketsNoCharge,
      ticketsTransient: acc.ticketsTransient + r.ticketsTransient,
      ticketsMonthly: acc.ticketsMonthly + r.ticketsMonthly,
      ticketsMisc: acc.ticketsMisc + r.ticketsMisc,
      grossRevenue: addMoney(acc.grossRevenue, r.grossRevenue),
      netRevenue: addMoney(acc.netRevenue, r.netRevenue),
      grossCash: addMoney(acc.grossCash, r.grossCash),
      grossCc: addMoney(acc.grossCc, r.grossCc),
      grossCharge: addMoney(acc.grossCharge, r.grossCharge),
      taxTotal: addMoney(acc.taxTotal, r.taxTotal),
      ccFeeTotal: addMoney(acc.ccFeeTotal, r.ccFeeTotal),
      tipsTotal: addMoney(acc.tipsTotal, r.tipsTotal),
    }),
    {
      ticketsActivity: 0,
      ticketsPaid: 0,
      ticketsVoid: 0,
      ticketsZero: 0,
      ticketsNoCharge: 0,
      ticketsTransient: 0,
      ticketsMonthly: 0,
      ticketsMisc: 0,
      grossRevenue: "0.00",
      netRevenue: "0.00",
      grossCash: "0.00",
      grossCc: "0.00",
      grossCharge: "0.00",
      taxTotal: "0.00",
      ccFeeTotal: "0.00",
      tipsTotal: "0.00",
    }
  );
}

/** 2.5 Rate & Payment Breakdown: drills into raw transactions for a date range. */
export function getRatePaymentBreakdown(garageId: string, startDate: string, endDate: string) {
  const db = getDb();
  const scope = resolveGarageScope(garageId);
  const ph = scope.memberIds.map(() => "?").join(",");

  const rateBreakdown = db
    .prepare(
      `SELECT discount_name as rateName, COUNT(*) as ticketCount, SUM(CAST(total_amount as REAL)) as totalAmount
       FROM transactions_fact
       WHERE garage_id IN (${ph}) AND business_date BETWEEN ? AND ?
         AND entry_type = 'transient_ticket' AND is_void = 0
       GROUP BY discount_name ORDER BY totalAmount DESC`
    )
    .all(...scope.memberIds, startDate, endDate) as any[];

  const monthlyBreakdown = db
    .prepare(
      `SELECT contract_type as contractType, COUNT(*) as ticketCount, SUM(CAST(total_amount as REAL)) as totalAmount
       FROM transactions_fact
       WHERE garage_id IN (${ph}) AND business_date BETWEEN ? AND ?
         AND entry_type = 'monthly_ticket' AND is_void = 0
       GROUP BY contract_type ORDER BY totalAmount DESC`
    )
    .all(...scope.memberIds, startDate, endDate) as any[];

  // Manual ledger monthly payments also contribute to "monthly breakdown" for manual-mode garages.
  const manualMonthly = db
    .prepare(
      `SELECT contract_type as contractType, COUNT(*) as ticketCount, SUM(CAST(amount as REAL)) as totalAmount
       FROM monthly_parker_payments
       WHERE garage_id IN (${ph}) AND payment_bd_source BETWEEN ? AND ?
       GROUP BY contract_type ORDER BY totalAmount DESC`
    )
    .all(...scope.memberIds, startDate, endDate) as any[];

  const paymentRowsRaw = db
    .prepare(
      `SELECT payment_method as method, card_brand as cardBrand, provider,
              COUNT(*) as ticketCount, SUM(CAST(total_amount as REAL)) as totalAmount
       FROM transactions_fact
       WHERE garage_id IN (${ph}) AND business_date BETWEEN ? AND ?
         AND is_void = 0 AND entry_type != 'monthly_ticket'
       GROUP BY payment_method, card_brand, provider`
    )
    .all(...scope.memberIds, startDate, endDate) as any[];

  const paymentSummary = new Map<string, { label: string; ticketCount: number; totalAmount: number }>();
  for (const r of paymentRowsRaw) {
    let label: string;
    if (r.method === "cash") label = "Cash";
    else if (r.method === "credit_card") label = normalizeCardBrand(r.cardBrand);
    else label = "Charge Ticket";
    const cur = paymentSummary.get(label) ?? { label, ticketCount: 0, totalAmount: 0 };
    cur.ticketCount += r.ticketCount;
    cur.totalAmount += r.totalAmount;
    paymentSummary.set(label, cur);
  }

  const miscRaw = db
    .prepare(
      `SELECT COUNT(*) as ticketCount, SUM(CAST(total_amount as REAL)) as totalAmount
       FROM transactions_fact
       WHERE garage_id IN (${ph}) AND business_date BETWEEN ? AND ?
         AND entry_type = 'misc_account' AND is_void = 0`
    )
    .get(...scope.memberIds, startDate, endDate) as any;

  return {
    rateBreakdown: rateBreakdown.map((r) => ({ rateName: r.rateName ?? "Unspecified", ticketCount: r.ticketCount, totalAmount: (r.totalAmount ?? 0).toFixed(2) })),
    monthlyBreakdown: [...monthlyBreakdown, ...manualMonthly]
      .reduce((acc: any[], r) => {
        const existing = acc.find((a) => a.contractType === (r.contractType ?? "Unspecified"));
        if (existing) {
          existing.ticketCount += r.ticketCount;
          existing.totalAmount += r.totalAmount ?? 0;
        } else {
          acc.push({ contractType: r.contractType ?? "Unspecified", ticketCount: r.ticketCount, totalAmount: r.totalAmount ?? 0 });
        }
        return acc;
      }, [])
      .map((r: any) => ({ ...r, totalAmount: r.totalAmount.toFixed(2) })),
    paymentSummary: Array.from(paymentSummary.values()).map((r) => ({ ...r, totalAmount: r.totalAmount.toFixed(2) })),
    miscSummary: { ticketCount: miscRaw?.ticketCount ?? 0, totalAmount: (miscRaw?.totalAmount ?? 0).toFixed(2) },
  };
}

/** 2.6 Recomputation: runs a single SQL aggregation query per garage per date using
 *  FILTER-equivalent CASE WHEN expressions, then upserts into shift_report_daily. */
export function recomputeShiftReport(garageId: string, businessDate: string, businessRulesVersion = 3) {
  const db = getDb();
  const row = db
    .prepare(
      `SELECT
        COUNT(*) as ticketsActivity,
        SUM(CASE WHEN is_paid = 1 THEN 1 ELSE 0 END) as ticketsPaid,
        SUM(CASE WHEN is_void = 1 THEN 1 ELSE 0 END) as ticketsVoid,
        SUM(CASE WHEN is_zero = 1 AND is_void = 0 THEN 1 ELSE 0 END) as ticketsZero,
        SUM(CASE WHEN is_no_charge = 1 AND is_void = 0 THEN 1 ELSE 0 END) as ticketsNoCharge,
        SUM(CASE WHEN entry_type = 'transient_ticket' AND is_void = 0 THEN 1 ELSE 0 END) as ticketsTransient,
        SUM(CASE WHEN entry_type = 'monthly_ticket' AND is_void = 0 THEN 1 ELSE 0 END) as ticketsMonthly,
        SUM(CASE WHEN entry_type = 'misc_account' AND is_void = 0 THEN 1 ELSE 0 END) as ticketsMisc,
        SUM(CASE WHEN is_void = 0 THEN CAST(total_amount as REAL) ELSE 0 END) as grossRevenue,
        SUM(CASE WHEN is_void = 0 THEN CAST(total_amount as REAL) - CAST(cc_fee_amount as REAL) ELSE 0 END) as netRevenue,
        SUM(CASE WHEN is_void = 0 AND is_cash = 1 THEN CAST(total_amount as REAL) ELSE 0 END) as grossCash,
        SUM(CASE WHEN is_void = 0 AND is_credit_card = 1 THEN CAST(total_amount as REAL) ELSE 0 END) as grossCc,
        SUM(CASE WHEN is_void = 0 AND is_charge = 1 THEN CAST(total_amount as REAL) ELSE 0 END) as grossCharge,
        SUM(CASE WHEN is_void = 0 THEN CAST(tax_amount as REAL) ELSE 0 END) as taxTotal,
        SUM(CASE WHEN is_void = 0 THEN CAST(cc_fee_amount as REAL) ELSE 0 END) as ccFeeTotal,
        SUM(CASE WHEN is_void = 0 THEN CAST(tip_amount as REAL) ELSE 0 END) as tipsTotal
      FROM transactions_fact WHERE garage_id = ? AND business_date = ?`
    )
    .get(garageId, businessDate) as any;

  db.prepare(
    `INSERT INTO shift_report_daily (
      garage_id, business_date, tickets_activity, tickets_paid, tickets_void, tickets_zero, tickets_no_charge,
      tickets_transient, tickets_monthly, tickets_misc, gross_revenue, net_revenue, gross_cash, gross_cc, gross_charge,
      tax_total, cc_fee_total, tips_total, business_rules_version, computed_at
    ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,datetime('now'))
    ON CONFLICT(garage_id, business_date) DO UPDATE SET
      tickets_activity=excluded.tickets_activity, tickets_paid=excluded.tickets_paid, tickets_void=excluded.tickets_void,
      tickets_zero=excluded.tickets_zero, tickets_no_charge=excluded.tickets_no_charge, tickets_transient=excluded.tickets_transient,
      tickets_monthly=excluded.tickets_monthly, tickets_misc=excluded.tickets_misc, gross_revenue=excluded.gross_revenue,
      net_revenue=excluded.net_revenue, gross_cash=excluded.gross_cash, gross_cc=excluded.gross_cc, gross_charge=excluded.gross_charge,
      tax_total=excluded.tax_total, cc_fee_total=excluded.cc_fee_total, tips_total=excluded.tips_total,
      business_rules_version=excluded.business_rules_version, computed_at=datetime('now')`
  ).run(
    garageId,
    businessDate,
    row.ticketsActivity ?? 0,
    row.ticketsPaid ?? 0,
    row.ticketsVoid ?? 0,
    row.ticketsZero ?? 0,
    row.ticketsNoCharge ?? 0,
    row.ticketsTransient ?? 0,
    row.ticketsMonthly ?? 0,
    row.ticketsMisc ?? 0,
    (row.grossRevenue ?? 0).toFixed(2),
    (row.netRevenue ?? 0).toFixed(2),
    (row.grossCash ?? 0).toFixed(2),
    (row.grossCc ?? 0).toFixed(2),
    (row.grossCharge ?? 0).toFixed(2),
    (row.taxTotal ?? 0).toFixed(2),
    (row.ccFeeTotal ?? 0).toFixed(2),
    (row.tipsTotal ?? 0).toFixed(2),
    businessRulesVersion
  );
}
