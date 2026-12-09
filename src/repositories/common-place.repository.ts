import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';

import { LatLon } from '@common';
import { CommonPlaceEntity, CommonPlaceSyncEntity } from '@entities';
import { BaseRepository } from '@lib/typeorm/base.repository';
import * as I from './interfaces/common-place.interface';

/**
 * Jalat's common places (places.common_places): search, vector tiles and the sync's writes.
 * The table is a copy of ZoneCommonPlaces in the User Service, refreshed by the admin service.
 */
@Injectable()
export class CommonPlaceRepository extends BaseRepository<CommonPlaceEntity> {
  constructor(dataSource: DataSource) {
    super(CommonPlaceEntity, dataSource);
  }

  /** Creates the places schema if missing (admin service start). */
  async $ensureSchema(): Promise<void> {
    await this.query(I.COMMON_PLACES_SCHEMA);
  }

  /**
   * Name search, Khmer and English: substring and fuzzy (trigram) matches on the normalised name,
   * with the same normalisation and scale as the name index (geocoding.suggest), plus a bonus for
   * places near `near`.
   */
  async $suggest(query: string, limit: number, near?: LatLon): Promise<I.CommonPlaceSuggestion[]> {
    const rows = await this.$runSQL<I.CommonPlaceSuggestRow[]>(
      `WITH q AS (SELECT geocoding.normalize(:query) AS q)
       SELECT c.id, c.zone_id, c.name, c.lat, c.lon,
              CASE WHEN c.norm = q.q THEN 'exact'
                   WHEN c.norm LIKE geocoding.like_escape(q.q) || '%' THEN 'prefix'
                   WHEN c.norm LIKE '%' || geocoding.like_escape(q.q) || '%' THEN 'contains'
                   ELSE 'fuzzy' END AS match,
              (CASE WHEN c.norm = q.q THEN 0.3
                    WHEN c.norm LIKE geocoding.like_escape(q.q) || '%' THEN 0.2
                    WHEN c.norm LIKE '%' || geocoding.like_escape(q.q) || '%' THEN 0.1
                    ELSE 0 END
               + 0.2 * word_similarity(q.q, c.norm)
               + CASE WHEN CAST(:lon AS float8) IS NULL OR CAST(:lat AS float8) IS NULL THEN 0
                      ELSE 0.15 * exp(-ST_Distance(c.geom::geography,
                                      ST_SetSRID(ST_MakePoint(:lon, :lat), 4326)::geography) / 20000) END
              )::real AS score
       FROM places.common_places c, q
       WHERE char_length(q.q) >= 2
         AND (c.norm LIKE '%' || geocoding.like_escape(q.q) || '%' OR q.q <% c.norm)
       ORDER BY score DESC, c.name
       LIMIT :limit`,
      { query, limit, lon: near?.lon ?? null, lat: near?.lat ?? null }
    );
    return rows.map(r => ({ id: r.id, zoneId: r.zone_id, name: r.name, lat: r.lat, lon: r.lon, match: r.match, score: Number(r.score) }));
  }

  /** One Mapbox vector tile (layer `common_places`: id, name), or null when the tile is empty. */
  async $tile(z: number, x: number, y: number): Promise<Buffer | null> {
    if (z < I.COMMON_PLACES_TILE_MIN_ZOOM) return null;
    const [row] = await this.$runSQL<{ mvt: Buffer | null }[]>(
      `WITH b AS (SELECT ST_TileEnvelope(:z, :x, :y) AS env),
       f AS (
         SELECT c.id::text AS id, c.name,
                ST_AsMVTGeom(ST_Transform(c.geom, 3857), b.env, 4096, 64, true) AS geom
         FROM places.common_places c, b
         WHERE c.geom && ST_Transform(ST_Expand(b.env, (ST_XMax(b.env) - ST_XMin(b.env)) * 64 / 4096), 4326)
       )
       SELECT ST_AsMVT(f.*, :layer, 4096, 'geom') AS mvt FROM f WHERE f.geom IS NOT NULL`,
      { z, x, y, layer: I.COMMON_PLACES_TILE_LAYER }
    );
    return row?.mvt?.length ? row.mvt : null;
  }

  /**
   * Makes the table equal to `places` in one transaction: inserts new ones, updates changed ones,
   * deletes the ones no longer present. Readers see the old or the new set, never a mix.
   */
  async $replaceAll(places: I.CommonPlaceInput[]): Promise<I.ReplaceResult> {
    return this.manager.transaction(async tx => {
      const run = async <R>(sql: string, params: Record<string, unknown>) => {
        const [q, p] = tx.connection.driver.escapeQueryWithParameters(sql, params, {});
        return (await tx.query(q, p)) as R;
      };
      const ids = places.map(p => p.id);
      const upserted = await run<{ inserted: boolean }[]>(
        `INSERT INTO places.common_places AS c (id, zone_id, name, norm, lat, lon, geom, source_created_at, synced_at)
         SELECT s.id, s.zone_id, s.name, geocoding.normalize(s.name), s.lat, s.lon,
                ST_SetSRID(ST_MakePoint(s.lon, s.lat), 4326), s.created_at, now()
         FROM unnest(:ids::uuid[], :zoneIds::text[], :names::text[], :lats::float8[], :lons::float8[], :createdAts::timestamptz[])
              AS s(id, zone_id, name, lat, lon, created_at)
         ON CONFLICT (id) DO UPDATE
           SET zone_id = EXCLUDED.zone_id, name = EXCLUDED.name, norm = EXCLUDED.norm, lat = EXCLUDED.lat,
               lon = EXCLUDED.lon, geom = EXCLUDED.geom, source_created_at = EXCLUDED.source_created_at, synced_at = now()
           WHERE (c.zone_id, c.name, c.lat, c.lon) IS DISTINCT FROM (EXCLUDED.zone_id, EXCLUDED.name, EXCLUDED.lat, EXCLUDED.lon)
         RETURNING (xmax = 0) AS inserted`,
        {
          ids,
          zoneIds: places.map(p => p.zoneId),
          names: places.map(p => p.name),
          lats: places.map(p => p.lat),
          lons: places.map(p => p.lon),
          createdAts: places.map(p => p.sourceCreatedAt?.toISOString() ?? null)
        }
      );
      // Counted in a SELECT: for a bare DELETE, TypeORM's Postgres driver returns [rows, rowCount].
      const [{ deleted }] = await run<{ deleted: number }[]>(
        `WITH d AS (DELETE FROM places.common_places WHERE NOT (id = ANY(:ids::uuid[])) RETURNING 1)
         SELECT count(*)::int AS deleted FROM d`,
        { ids }
      );
      const inserted = upserted.filter(r => r.inserted).length;
      return { inserted, updated: upserted.length - inserted, deleted };
    });
  }

  /** Number of common places stored. */
  $count(): Promise<number> {
    return this.count();
  }

  // --- sync history -----------------------------------------------------------------------

  /** Records a run that started now; returns its id. */
  async $startSync(trigger: 'schedule' | 'manual'): Promise<string> {
    const { identifiers } = await this.manager
      .getRepository(CommonPlaceSyncEntity)
      .insert({ startedAt: new Date(), status: 'running', trigger });
    return String(identifiers[0].id);
  }

  async $finishSync(id: string, result: Partial<CommonPlaceSyncEntity>): Promise<void> {
    await this.manager.getRepository(CommonPlaceSyncEntity).update({ id }, { ...result, finishedAt: new Date() });
  }

  /** The latest runs, newest first. */
  $syncHistory(limit: number): Promise<CommonPlaceSyncEntity[]> {
    return this.manager.getRepository(CommonPlaceSyncEntity).find({ order: { startedAt: 'DESC' }, take: limit });
  }

  /** The content version of the last successful sync ('none' before the first). Search caches key on it. */
  async $version(): Promise<string> {
    const [last] = await this.manager
      .getRepository(CommonPlaceSyncEntity)
      .find({ where: { status: 'ok' }, order: { startedAt: 'DESC' }, take: 1, select: { id: true, version: true } });
    return last?.version ?? 'none';
  }
}
