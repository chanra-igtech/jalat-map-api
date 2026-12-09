import { Column, Entity, PrimaryColumn } from 'typeorm';

/**
 * places.common_places: Jalat's common places (ZoneCommonPlaces in the User Service database)
 * that have a point, copied by the admin service's sync. Owned here: COMMON_PLACES_SCHEMA in
 * repositories/interfaces/common-place.interface.ts creates it.
 */
@Entity({ schema: 'places', name: 'common_places' })
export class CommonPlaceEntity {
  /** ZoneCommonPlaces.id in the User Service. */
  @PrimaryColumn('uuid')
  id: string;

  @Column('text', { name: 'zone_id', nullable: true })
  zoneId: string | null;

  @Column('text')
  name: string;

  /** geocoding.normalize(name): what searches compare against. */
  @Column('text', { select: false })
  norm: string;

  /** Point, EPSG:4326. Not selected by default: query it with PostGIS functions. */
  @Column('geometry', { spatialFeatureType: 'Point', srid: 4326, select: false })
  geom: unknown;

  @Column('double precision')
  lat: number;

  @Column('double precision')
  lon: number;

  @Column('timestamptz', { name: 'source_created_at', nullable: true })
  sourceCreatedAt: Date | null;

  @Column('timestamptz', { name: 'synced_at' })
  syncedAt: Date;
}
