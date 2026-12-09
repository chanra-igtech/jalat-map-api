import { Injectable } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';

import { AdminLookupRow } from '@api/geocoding/normalizer/address-normalizer';
import { LatLon } from '@common';
import { AdminUnitEntity, IndexInfoEntity } from '@entities';
import * as I from './interfaces/place-index.interface';

/**
 * The app database built by the pipeline (Phase 3): the name index (geocoding.suggest) and the
 * official admin boundaries (admin.lookup, COD-AB matched to OSM). Plain tables are read through
 * their entities; the PostGIS functions and lateral joins stay raw SQL (DataSource.query).
 */
@Injectable()
export class PlaceIndexRepository {
  private provinceList?: Promise<I.Province[]>;

  constructor(
    @InjectDataSource() private readonly db: DataSource,
    @InjectRepository(AdminUnitEntity) private readonly units: Repository<AdminUnitEntity>,
    @InjectRepository(IndexInfoEntity) private readonly indexInfoRows: Repository<IndexInfoEntity>
  ) {}

  /** Official provinces with their extents (static between pipeline runs; loaded once per process). */
  provinces(): Promise<I.Province[]> {
    this.provinceList ??= this.units
      .createQueryBuilder('u')
      .select(['u.pcode', 'u.code', 'u.nameEn', 'u.nameKm', 'u.unitType', 'u.sourceId'])
      .addSelect('ST_XMin(u.geom)', 'x1')
      .addSelect('ST_YMin(u.geom)', 'y1')
      .addSelect('ST_XMax(u.geom)', 'x2')
      .addSelect('ST_YMax(u.geom)', 'y2')
      .where('u.level = 1')
      .getRawAndEntities()
      .then(({ raw, entities }) =>
        entities.map((u, i): I.Province => {
          const { x1, y1, x2, y2 } = raw[i] as Record<'x1' | 'y1' | 'x2' | 'y2', number>;
          return {
            level: 1,
            pcode: u.pcode,
            code: u.code,
            name_en: u.nameEn,
            name_km: u.nameKm,
            unit_type: u.unitType,
            source_id: u.sourceId,
            distance_m: 0,
            bbox: [x1, y1, x2, y2]
          } as I.Province;
        })
      )
      .catch(err => {
        this.provinceList = undefined;
        throw err;
      });
    return this.provinceList;
  }

  /** Name-index suggestions: substring and fuzzy matches, Khmer included. */
  async suggest(query: string, limit: number, near?: LatLon): Promise<I.PlaceSuggestion[]> {
    const rows: I.SuggestRow[] = await this.db.query(
      'SELECT osm_type, osm_id, class, type, matched_name, names, lon, lat, postcode, score FROM geocoding.suggest($1, $2, $3, $4)',
      [query, limit, near?.lon ?? null, near?.lat ?? null]
    );
    return rows.map(r => ({
      osmType: r.osm_type,
      osmId: Number(r.osm_id),
      names: r.names,
      category: r.class,
      type: r.type,
      lat: r.lat,
      lon: r.lon,
      source: 'name-index' as const,
      matchedName: r.matched_name,
      score: r.score,
      postcode: r.postcode
    }));
  }

  /** admin.lookup for many points in one round trip; result[i] holds the rows for points[i]. */
  async adminLookup(points: LatLon[], toleranceM = I.ADMIN_TOLERANCE_M): Promise<AdminLookupRow[][]> {
    if (!points.length) return [];
    const rows: (AdminLookupRow & { i: number })[] = await this.db.query(
      `SELECT p.i, l.level, l.pcode, l.code, l.name_en, l.name_km, l.unit_type, l.source_id, l.distance_m
       FROM unnest($1::float8[], $2::float8[]) WITH ORDINALITY AS p(lon, lat, i)
       CROSS JOIN LATERAL admin.lookup(p.lon, p.lat, $3) l
       ORDER BY p.i, l.level`,
      [points.map(p => p.lon), points.map(p => p.lat), toleranceM]
    );
    const out: AdminLookupRow[][] = points.map(() => []);
    for (const { i, ...row } of rows) out[Number(i) - 1].push({ ...row, level: Number(row.level), distance_m: Number(row.distance_m) });
    return out;
  }

  /**
   * For OSM admin boundaries matched to an official unit: a point inside that unit, when the
   * engine's point for the boundary is not inside it (e.g. Kep's OSM centroid lies at sea).
   */
  async unitPointsForRelations(items: I.RelationPoint[]): Promise<Map<number, LatLon>> {
    const out = new Map<number, LatLon>();
    if (!items.length) return out;
    const rows: I.UnitPointRow[] = await this.db.query(
      `SELECT i.osm_id, ST_X(s.p) AS lon, ST_Y(s.p) AS lat
       FROM unnest($1::bigint[], $2::float8[], $3::float8[]) AS i(osm_id, lon, lat)
       JOIN LATERAL (SELECT u.geom FROM admin.units u WHERE u.osm_relation_id = i.osm_id ORDER BY u.level DESC LIMIT 1) u ON true
       CROSS JOIN LATERAL (SELECT ST_PointOnSurface(u.geom) AS p) s
       WHERE NOT ST_Intersects(u.geom, ST_SetSRID(ST_MakePoint(i.lon, i.lat), 4326))`,
      [items.map(i => i.osmId), items.map(i => i.lon), items.map(i => i.lat)]
    );
    for (const r of rows) out.set(Number(r.osm_id), { lon: r.lon, lat: r.lat });
    return out;
  }

  async indexInfo(): Promise<I.IndexInfo | null> {
    const [r] = await this.indexInfoRows.find({ take: 1 });
    return r ? { builtAt: r.builtAt.toISOString(), nominatimDataUpdated: r.nominatimDataUpdated?.toISOString() ?? null, places: r.places } : null;
  }
}
