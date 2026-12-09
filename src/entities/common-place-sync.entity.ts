import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';

/** places.common_place_syncs: one row per sync run of common places (history and status). */
@Entity({ schema: 'places', name: 'common_place_syncs' })
export class CommonPlaceSyncEntity {
  @PrimaryGeneratedColumn('identity', { type: 'bigint' })
  id: string;

  @Column('timestamptz', { name: 'started_at' })
  startedAt: Date;

  @Column('timestamptz', { name: 'finished_at', nullable: true })
  finishedAt: Date | null;

  /** ok, failed or refused (a safety check stopped it; nothing changed). */
  @Column('text')
  status: string;

  /** schedule or manual */
  @Column('text')
  trigger: string;

  /** Rows read from the User Service. */
  @Column('int', { default: 0 })
  fetched: number;

  @Column('int', { default: 0 })
  inserted: number;

  @Column('int', { default: 0 })
  updated: number;

  @Column('int', { default: 0 })
  deleted: number;

  /** Rows left out, by reason (no_coordinates, outside_map, lat_lon_swapped, empty_name). */
  @Column('jsonb', { default: {} })
  skipped: Record<string, number>;

  /** Content hash of the synced places; changes whenever a place is added, moved, renamed or removed. */
  @Column('text', { nullable: true })
  version: string | null;

  @Column('text', { nullable: true })
  error: string | null;
}
