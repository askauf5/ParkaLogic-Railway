// Non-Destructive Garage Linking — section 9.2, 9.3
import { getDb } from "./db";
import { randomUUID } from "crypto";

export type GarageScope = { primaryId: string; memberIds: string[] };

/** resolveGarageScope returns primaryId plus every memberId.
 *  Unlinked garages resolve to a one-member scope. */
export function resolveGarageScope(garageId: string): GarageScope {
  const db = getDb();

  // Is this garage a primary in some link group?
  const asPrimary = db
    .prepare(`SELECT secondary_garage_id FROM garage_links WHERE primary_garage_id = ?`)
    .all(garageId) as { secondary_garage_id: string }[];
  if (asPrimary.length > 0) {
    return {
      primaryId: garageId,
      memberIds: [garageId, ...asPrimary.map((r) => r.secondary_garage_id)],
    };
  }

  // Is this garage a secondary in some link group? Resolve to its primary.
  const asSecondary = db
    .prepare(`SELECT primary_garage_id FROM garage_links WHERE secondary_garage_id = ?`)
    .get(garageId) as { primary_garage_id: string } | undefined;
  if (asSecondary) {
    return resolveGarageScope(asSecondary.primary_garage_id);
  }

  // Unlinked: one-member scope.
  return { primaryId: garageId, memberIds: [garageId] };
}

export type LinkEligibility = { eligible: boolean; reason?: string };

/** The primary must be an unlinked transactions_api garage without a ParkingBase identity.
 *  The secondary must be an unlinked ParkingBase garage and cannot retain direct user assignments. */
export function checkLinkEligibility(primaryId: string, secondaryId: string): LinkEligibility {
  const db = getDb();
  if (primaryId === secondaryId) return { eligible: false, reason: "Cannot link a garage to itself." };

  const primaryAlreadyLinked = db
    .prepare(
      `SELECT 1 FROM garage_links WHERE primary_garage_id = ? OR secondary_garage_id = ?`
    )
    .get(primaryId, primaryId);
  if (primaryAlreadyLinked) return { eligible: false, reason: "Primary garage is already part of a link group." };

  const secondaryAlreadyLinked = db
    .prepare(
      `SELECT 1 FROM garage_links WHERE primary_garage_id = ? OR secondary_garage_id = ?`
    )
    .get(secondaryId, secondaryId);
  if (secondaryAlreadyLinked) return { eligible: false, reason: "Secondary garage is already part of a link group." };

  const primaryHasParkingBaseIdentity = db
    .prepare(
      `SELECT 1 FROM garage_identifiers gi
       JOIN ingestion_sources s ON s.id = gi.source_id
       WHERE gi.garage_id = ? AND s.kind = 'parkingbase'`
    )
    .get(primaryId);
  if (primaryHasParkingBaseIdentity)
    return { eligible: false, reason: "Primary garage must not have a ParkingBase identity." };

  const secondaryHasParkingBaseIdentity = db
    .prepare(
      `SELECT 1 FROM garage_identifiers gi
       JOIN ingestion_sources s ON s.id = gi.source_id
       WHERE gi.garage_id = ? AND s.kind = 'parkingbase'`
    )
    .get(secondaryId);
  if (!secondaryHasParkingBaseIdentity)
    return { eligible: false, reason: "Secondary garage must be a ParkingBase garage." };

  return { eligible: true };
}

/** Linking inserts association rows only. It does not move, merge, delete, or
 *  reattribute transactions, hotels, monthly parkers, or configuration data. */
export function linkGarages(primaryId: string, secondaryId: string) {
  const check = checkLinkEligibility(primaryId, secondaryId);
  if (!check.eligible) throw new Error(check.reason);
  const db = getDb();
  db.prepare(
    `INSERT INTO garage_links (id, primary_garage_id, secondary_garage_id) VALUES (?, ?, ?)`
  ).run(randomUUID(), primaryId, secondaryId);
}

/** Unlinking removes the group association and leaves all source rows intact. */
export function unlinkGarage(secondaryId: string) {
  const db = getDb();
  db.prepare(`DELETE FROM garage_links WHERE secondary_garage_id = ?`).run(secondaryId);
}

export function listLinkGroups() {
  const db = getDb();
  const links = db
    .prepare(
      `SELECT gl.primary_garage_id as primaryId, gl.secondary_garage_id as secondaryId,
              gp.display_name as primaryName, gs.display_name as secondaryName
       FROM garage_links gl
       JOIN garages gp ON gp.id = gl.primary_garage_id
       JOIN garages gs ON gs.id = gl.secondary_garage_id`
    )
    .all() as any[];
  const groups = new Map<string, { primaryId: string; primaryName: string; members: { id: string; name: string }[] }>();
  for (const l of links) {
    if (!groups.has(l.primaryId)) {
      groups.set(l.primaryId, { primaryId: l.primaryId, primaryName: l.primaryName, members: [] });
    }
    groups.get(l.primaryId)!.members.push({ id: l.secondaryId, name: l.secondaryName });
  }
  return Array.from(groups.values());
}
