// Source-Aware Ingestion & Linked Garages — section 9.1
// GarageNet and ParkingBase feed the same normalized transaction pipeline
// through this source registry. GarageNet is the default transactions_api
// source. Each configured ParkingBase account becomes a distinct source
// whose ID is persisted on fact and raw rows.

import { getDb } from "../../db";

export const GARAGENET_SOURCE_ID = "transactions_api";

export type IngestionSource = {
  id: string;
  kind: "garagenet" | "parkingbase";
  label: string;
  autoSync: boolean;
  lastSyncedAt: string | null;
};

export function listSources(): IngestionSource[] {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT id, kind, label, auto_sync as autoSync, last_synced_at as lastSyncedAt
       FROM ingestion_sources ORDER BY (kind = 'garagenet') DESC, id ASC`
    )
    .all() as any[];
  return rows.map((r) => ({ ...r, autoSync: !!r.autoSync }));
}

export function registerParkingBaseAccount(accountId: string, label: string, autoSync = true) {
  const db = getDb();
  const id = `parkingbase:${accountId}`;
  db.prepare(
    `INSERT OR IGNORE INTO ingestion_sources (id, kind, label, auto_sync) VALUES (?, 'parkingbase', ?, ?)`
  ).run(id, label, autoSync ? 1 : 0);
  return id;
}

/** The all-source incremental cron processes every configured source that opts into automatic sync. */
export function sourcesForIncrementalSync(): IngestionSource[] {
  return listSources().filter((s) => s.autoSync);
}

/** Known online reservation providers — used to distinguish walk-up transient from online tickets. */
export const ONLINE_PROVIDERS = [
  "SpotHero",
  "ParkWhiz",
  "Way.com",
  "BestParking",
  "ParkMe",
  "Parkopedia",
  "On-Air-Parking",
  "Park-n-Save",
] as const;

export function normalizeCardBrand(raw: string | null | undefined): string {
  if (!raw) return "Unknown";
  const key = raw.trim().toLowerCase();
  if (key === "mc" || key === "mastercard") return "MasterCard";
  if (key === "amex" || key === "american express") return "American Express";
  if (key === "visa") return "Visa";
  if (key === "discover") return "Discover";
  return raw;
}
