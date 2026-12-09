import { createHash } from 'crypto';

import { CommonPlaceInput } from '@repositories';

/** A row of "ZoneCommonPlaces" in the User Service database. */
export interface SourceRow {
  id: string;
  zoneId: string | null;
  placeName: string | null;
  latitude: number | string | null;
  longitude: number | string | null;
  createdAt: Date | null;
}

export const SOURCE_QUERY =
  'SELECT id::text AS id, "zoneId"::text AS "zoneId", "placeName", latitude, longitude, "createdAt" FROM "ZoneCommonPlaces"';

export type SkipReason = 'empty_name' | 'no_coordinates' | 'invalid_coordinates' | 'lat_lon_swapped' | 'outside_map' | 'invalid_id';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const inBox = (lon: number, lat: number, [x1, y1, x2, y2]: [number, number, number, number]) => lon >= x1 && lon <= x2 && lat >= y1 && lat <= y2;

/**
 * Keeps the rows that can go on the map; counts the others by reason. Nothing is guessed: a point
 * that only fits with latitude and longitude swapped is left out (and reported), not swapped.
 * `bounds` is the map's extent [minLon, minLat, maxLon, maxLat] (with a margin).
 */
export function checkSourceRows(rows: SourceRow[], bounds: [number, number, number, number]) {
  const places: CommonPlaceInput[] = [];
  const skipped: Partial<Record<SkipReason, number>> = {};
  const skip = (r: SkipReason) => (skipped[r] = (skipped[r] ?? 0) + 1);
  for (const row of rows) {
    const name = (row.placeName ?? '').normalize('NFC').replace(/\s+/g, ' ').trim().slice(0, 255);
    if (!UUID.test(row.id ?? '')) skip('invalid_id');
    else if (!name) skip('empty_name');
    else if (row.latitude === null || row.longitude === null || row.latitude === '' || row.longitude === '') skip('no_coordinates');
    else {
      const lat = Number(row.latitude);
      const lon = Number(row.longitude);
      if (!Number.isFinite(lat) || !Number.isFinite(lon) || (lat === 0 && lon === 0)) skip('invalid_coordinates');
      else if (inBox(lon, lat, bounds)) {
        places.push({ id: row.id.toLowerCase(), zoneId: row.zoneId || null, name, lat, lon, sourceCreatedAt: row.createdAt ?? null });
      } else if (inBox(lat, lon, bounds)) skip('lat_lon_swapped');
      else if (Math.abs(lat) > 90 || Math.abs(lon) > 180) skip('invalid_coordinates');
      else skip('outside_map');
    }
  }
  return { places, skipped: skipped as Record<string, number> };
}

/** Content hash of a set of places: changes when any place is added, removed, renamed or moved. */
export function placesVersion(places: CommonPlaceInput[]): string {
  const h = createHash('sha256');
  for (const p of [...places].sort((a, b) => a.id.localeCompare(b.id))) h.update(`${p.id}|${p.name}|${p.lat}|${p.lon}\n`);
  return h.digest('hex').slice(0, 16);
}

/** true when applying `next` would drop more than half of `current` places (refused unless forced). */
export function dropsTooMany(current: number, next: number): boolean {
  return current > 0 && next < current / 2;
}
