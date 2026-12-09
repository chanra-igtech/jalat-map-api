import { Column, Entity, PrimaryColumn } from 'typeorm';

/**
 * geocoding.index_info: one row describing the name index (when built, from which Nominatim data).
 * Read-only here: jalat-map-config/pipeline/sql/geocoding-schema.sql creates it.
 */
@Entity({ schema: 'geocoding', name: 'index_info' })
export class IndexInfoEntity {
  /** Always true: the table holds a single row. */
  @PrimaryColumn('boolean', { default: true })
  id: boolean;

  @Column('timestamptz', { name: 'built_at' })
  builtAt: Date;

  @Column('timestamptz', { name: 'nominatim_data_updated', nullable: true })
  nominatimDataUpdated: Date | null;

  @Column('int')
  places: number;

  @Column('int')
  names: number;
}
