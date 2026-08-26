// Garage Configuration — section 8
import { getDb } from "./db";

export type Garage = {
  id: string;
  displayName: string;
  timezone: string;
  totalSpaces: number | null;
  monthlySpaces: number | null;
  transientSpaces: number | null;
  hotelSpaces: number | null;
  burdenRate: number;
  hotelTaxRate: number;
};

function mapGarage(r: any): Garage {
  return {
    id: r.id,
    displayName: r.display_name,
    timezone: r.timezone,
    totalSpaces: r.total_spaces,
    monthlySpaces: r.monthly_spaces,
    transientSpaces: r.transient_spaces,
    hotelSpaces: r.hotel_spaces,
    burdenRate: r.burden_rate,
    hotelTaxRate: r.hotel_tax_rate,
  };
}

export function listGarages(): Garage[] {
  const db = getDb();
  return (db.prepare(`SELECT * FROM garages ORDER BY display_name`).all() as any[]).map(mapGarage);
}

export function getGarage(id: string): Garage | undefined {
  const db = getDb();
  const r = db.prepare(`SELECT * FROM garages WHERE id = ?`).get(id) as any;
  return r ? mapGarage(r) : undefined;
}

export function updateFacilityConfig(
  id: string,
  cfg: Partial<Pick<Garage, "totalSpaces" | "monthlySpaces" | "transientSpaces" | "hotelSpaces">>
) {
  const db = getDb();
  const current = getGarage(id);
  if (!current) throw new Error("Garage not found");
  const merged = { ...current, ...cfg };
  db.prepare(
    `UPDATE garages SET total_spaces = ?, monthly_spaces = ?, transient_spaces = ?, hotel_spaces = ? WHERE id = ?`
  ).run(merged.totalSpaces, merged.monthlySpaces, merged.transientSpaces, merged.hotelSpaces, id);
}

export type BudgetConfig = {
  garageId: string;
  month: string;
  onlineTarget: string | null;
  transientTarget: string | null;
  monthlyTarget: string | null;
  hotelTarget: string | null;
  totalTarget: string | null;
  onlineGrossRateTarget: string | null;
  onlineNetRateTarget: string | null;
  transientGrossRateTarget: string | null;
  transientNetRateTarget: string | null;
  monthlyGrossRateTarget: string | null;
  monthlyNetRateTarget: string | null;
  hotelGrossRateTarget: string | null;
  hotelNetRateTarget: string | null;
};

function mapBudget(r: any): BudgetConfig {
  return {
    garageId: r.garage_id,
    month: r.month,
    onlineTarget: r.online_target,
    transientTarget: r.transient_target,
    monthlyTarget: r.monthly_target,
    hotelTarget: r.hotel_target,
    totalTarget: r.total_target,
    onlineGrossRateTarget: r.online_gross_rate_target,
    onlineNetRateTarget: r.online_net_rate_target,
    transientGrossRateTarget: r.transient_gross_rate_target,
    transientNetRateTarget: r.transient_net_rate_target,
    monthlyGrossRateTarget: r.monthly_gross_rate_target,
    monthlyNetRateTarget: r.monthly_net_rate_target,
    hotelGrossRateTarget: r.hotel_gross_rate_target,
    hotelNetRateTarget: r.hotel_net_rate_target,
  };
}

export function getBudgetConfig(garageId: string, month: string): BudgetConfig | undefined {
  const db = getDb();
  const r = db
    .prepare(`SELECT * FROM garage_budget_config WHERE garage_id = ? AND month = ?`)
    .get(garageId, month) as any;
  return r ? mapBudget(r) : undefined;
}

export function upsertBudgetConfig(cfg: BudgetConfig) {
  const db = getDb();
  db.prepare(
    `INSERT INTO garage_budget_config (
      garage_id, month, online_target, transient_target, monthly_target, hotel_target, total_target,
      online_gross_rate_target, online_net_rate_target, transient_gross_rate_target, transient_net_rate_target,
      monthly_gross_rate_target, monthly_net_rate_target, hotel_gross_rate_target, hotel_net_rate_target
    ) VALUES (@garageId, @month, @onlineTarget, @transientTarget, @monthlyTarget, @hotelTarget, @totalTarget,
      @onlineGrossRateTarget, @onlineNetRateTarget, @transientGrossRateTarget, @transientNetRateTarget,
      @monthlyGrossRateTarget, @monthlyNetRateTarget, @hotelGrossRateTarget, @hotelNetRateTarget)
    ON CONFLICT(garage_id, month) DO UPDATE SET
      online_target=excluded.online_target, transient_target=excluded.transient_target,
      monthly_target=excluded.monthly_target, hotel_target=excluded.hotel_target, total_target=excluded.total_target,
      online_gross_rate_target=excluded.online_gross_rate_target, online_net_rate_target=excluded.online_net_rate_target,
      transient_gross_rate_target=excluded.transient_gross_rate_target, transient_net_rate_target=excluded.transient_net_rate_target,
      monthly_gross_rate_target=excluded.monthly_gross_rate_target, monthly_net_rate_target=excluded.monthly_net_rate_target,
      hotel_gross_rate_target=excluded.hotel_gross_rate_target, hotel_net_rate_target=excluded.hotel_net_rate_target
    `
  ).run(cfg);
}
