// Daily Expense Management — section 7
import { getDb } from "./db";
import { addMoney, divMoney, moneyToNumber } from "./money";
import { resolveGarageScope } from "./garageLinks";

export type DailyExpense = {
  garageId: string;
  businessDate: string;
  payrollHourlyRate: number | null;
  payrollHours: number | null;
  payrollTotal: string | null;
  operatingExpenses: string | null;
  notes: string | null;
};

function mapExpense(r: any): DailyExpense {
  return {
    garageId: r.garage_id,
    businessDate: r.business_date,
    payrollHourlyRate: r.payroll_hourly_rate,
    payrollHours: r.payroll_hours,
    payrollTotal: r.payroll_total,
    operatingExpenses: r.operating_expenses,
    notes: r.notes,
  };
}

export function getMonthExpenses(garageId: string, monthStart: string, monthEnd: string): DailyExpense[] {
  const db = getDb();
  const scope = resolveGarageScope(garageId);
  const placeholders = scope.memberIds.map(() => "?").join(",");
  const rows = db
    .prepare(
      `SELECT * FROM garage_daily_expense WHERE garage_id IN (${placeholders}) AND business_date BETWEEN ? AND ? ORDER BY business_date`
    )
    .all(...scope.memberIds, monthStart, monthEnd) as any[];
  return rows.map(mapExpense);
}

export function upsertDailyExpense(e: DailyExpense) {
  const db = getDb();
  const payrollTotal =
    e.payrollTotal ??
    (e.payrollHourlyRate != null && e.payrollHours != null
      ? (e.payrollHourlyRate * e.payrollHours).toFixed(2)
      : null);
  db.prepare(
    `INSERT INTO garage_daily_expense (garage_id, business_date, payroll_hourly_rate, payroll_hours, payroll_total, operating_expenses, notes)
     VALUES (@garageId, @businessDate, @payrollHourlyRate, @payrollHours, @payrollTotal, @operatingExpenses, @notes)
     ON CONFLICT(garage_id, business_date) DO UPDATE SET
       payroll_hourly_rate=excluded.payroll_hourly_rate, payroll_hours=excluded.payroll_hours,
       payroll_total=excluded.payroll_total, operating_expenses=excluded.operating_expenses, notes=excluded.notes`
  ).run({ ...e, payrollTotal });
}

/** Bulk entry: set the same payroll rate, hours, and operating expense for every day in a month at once. */
export function bulkSetMonthExpenses(
  garageId: string,
  monthStart: string,
  monthEnd: string,
  values: { payrollHourlyRate: number; payrollHours: number; operatingExpenses: string; notes?: string | null }
) {
  const dates: string[] = [];
  let d = new Date(monthStart + "T00:00:00Z");
  const end = new Date(monthEnd + "T00:00:00Z");
  while (d <= end) {
    dates.push(d.toISOString().slice(0, 10));
    d.setUTCDate(d.getUTCDate() + 1);
  }
  for (const businessDate of dates) {
    upsertDailyExpense({
      garageId,
      businessDate,
      payrollHourlyRate: values.payrollHourlyRate,
      payrollHours: values.payrollHours,
      payrollTotal: (values.payrollHourlyRate * values.payrollHours).toFixed(2),
      operatingExpenses: values.operatingExpenses,
      notes: values.notes ?? null,
    });
  }
  return dates.length;
}

export type MonthlyExpenseAgg = {
  payrollTotal: string | null;
  payrollHours: number | null;
  weightedAvgRate: string | null;
  operatingExpenses: string | null;
  totalExpenses: string | null;
};

/** If no expense records have been entered for the month, returns null (not zero)
 *  fields so the UI can distinguish "no data entered" from "zero expenses". */
export function aggregateMonthlyExpenses(garageId: string, monthStart: string, monthEnd: string): MonthlyExpenseAgg {
  const rows = getMonthExpenses(garageId, monthStart, monthEnd);
  if (rows.length === 0) {
    return { payrollTotal: null, payrollHours: null, weightedAvgRate: null, operatingExpenses: null, totalExpenses: null };
  }
  const payrollTotal = addMoney(...rows.map((r) => r.payrollTotal));
  const operatingExpenses = addMoney(...rows.map((r) => r.operatingExpenses));
  const payrollHours = rows.reduce((s, r) => s + (r.payrollHours ?? 0), 0);
  const weightedSum = rows.reduce((s, r) => s + (r.payrollHourlyRate ?? 0) * (r.payrollHours ?? 0), 0);
  const weightedAvgRate = payrollHours > 0 ? (weightedSum / payrollHours).toFixed(2) : null;
  const totalExpenses = addMoney(payrollTotal, operatingExpenses);
  return { payrollTotal, payrollHours, weightedAvgRate, operatingExpenses, totalExpenses };
}
