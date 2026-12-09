import { Column, Entity, PrimaryColumn } from 'typeorm';

/**
 * admin.units: official provinces, districts and communes (COD-AB) matched to OSM boundaries.
 * Read-only here: jalat-map-config/pipeline/sql/admin-schema.sql creates it and the pipeline fills it.
 */
@Entity({ schema: 'admin', name: 'units' })
export class AdminUnitEntity {
  /** COD-AB pcode, e.g. KHM.012.002.001. */
  @PrimaryColumn('text')
  pcode: string;

  @Column('char', { length: 3 })
  country: string;

  /** 1 province, 2 district, 3 commune. */
  @Column('smallint')
  level: number;

  @Column('text', { name: 'parent_pcode', nullable: true })
  parentPcode: string | null;

  /** National (NCDD) code, e.g. 120201. */
  @Column('int', { nullable: true })
  code: number | null;

  @Column('text', { name: 'name_en' })
  nameEn: string;

  /** Without the type prefix; null when unknown. */
  @Column('text', { name: 'name_km', nullable: true })
  nameKm: string | null;

  @Column('text', { name: 'name_km_source', nullable: true })
  nameKmSource: string | null;

  /** capital, province, khan, krong, srok, sangkat or khum. */
  @Column('text', { name: 'unit_type', nullable: true })
  unitType: string | null;

  @Column('text', { name: 'unit_type_source', nullable: true })
  unitTypeSource: string | null;

  /** pg returns bigint as a string. */
  @Column('bigint', { name: 'osm_relation_id', nullable: true })
  osmRelationId: string | null;

  @Column('text', { name: 'osm_match', nullable: true })
  osmMatch: string | null;

  @Column('real', { name: 'osm_overlap', nullable: true })
  osmOverlap: number | null;

  @Column('text', { name: 'source_id' })
  sourceId: string;

  /** MultiPolygon, EPSG:4326. Not selected by default: query it with PostGIS functions. */
  @Column('geometry', { spatialFeatureType: 'MultiPolygon', srid: 4326, select: false })
  geom: unknown;
}
