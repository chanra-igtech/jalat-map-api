/** Types, SQL and constants of CommonPlaceRepository (places.*, see CommonPlaceEntity). */

/**
 * The places schema, owned by this repo and created by the admin service at start.
 * Needs PostGIS, pg_trgm and geocoding.normalize() (pipeline/sql/geocoding-schema.sql).
 */
export const COMMON_PLACES_SCHEMA = `
CREATE SCHEMA IF NOT EXISTS places;
CREATE TABLE IF NOT EXISTS places.common_places (
  id                 uuid PRIMARY KEY,
  zone_id            text,
  name               text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 255),
  norm               text NOT NULL,
  lat                double precision NOT NULL CHECK (lat BETWEEN -90 AND 90),
  lon                double precision NOT NULL CHECK (lon BETWEEN -180 AND 180),
  geom               geometry(Point, 4326) NOT NULL,
  source_created_at  timestamptz,
  synced_at          timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS common_places_geom_idx ON places.common_places USING gist (geom);
CREATE INDEX IF NOT EXISTS common_places_norm_idx ON places.common_places USING gin (norm gin_trgm_ops);
CREATE TABLE IF NOT EXISTS places.common_place_syncs (
  id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  started_at   timestamptz NOT NULL,
  finished_at  timestamptz,
  status       text NOT NULL CHECK (status IN ('running', 'ok', 'failed', 'refused')),
  trigger      text NOT NULL CHECK (trigger IN ('schedule', 'manual')),
  fetched      int NOT NULL DEFAULT 0,
  inserted     int NOT NULL DEFAULT 0,
  updated      int NOT NULL DEFAULT 0,
  deleted      int NOT NULL DEFAULT 0,
  skipped      jsonb NOT NULL DEFAULT '{}',
  version      text,
  error        text
);
CREATE INDEX IF NOT EXISTS common_place_syncs_started_idx ON places.common_place_syncs (started_at DESC);
`;

/** A common place ready to store (checked by the sync). */
export interface CommonPlaceInput {
  id: string;
  zoneId: string | null;
  name: string;
  lat: number;
  lon: number;
  sourceCreatedAt: Date | null;
}

export interface ReplaceResult {
  inserted: number;
  updated: number;
  deleted: number;
}

/** How a common place's name matched a search: exact > prefix > contains > fuzzy. */
export type CommonPlaceMatch = 'exact' | 'prefix' | 'contains' | 'fuzzy';

/** A row of the common place search. */
export interface CommonPlaceSuggestRow {
  id: string;
  zone_id: string | null;
  name: string;
  lat: number;
  lon: number;
  match: CommonPlaceMatch;
  score: number;
}

/** A common place that matched a search, as the geocoding service uses it. */
export interface CommonPlaceSuggestion {
  id: string;
  zoneId: string | null;
  name: string;
  lat: number;
  lon: number;
  match: CommonPlaceMatch;
  score: number;
}

/** Tiles are served from this zoom; lower zooms get an empty tile (the styles start at 12). */
export const COMMON_PLACES_TILE_MIN_ZOOM = 8;
/** The layer name inside the vector tiles. */
export const COMMON_PLACES_TILE_LAYER = 'common_places';
