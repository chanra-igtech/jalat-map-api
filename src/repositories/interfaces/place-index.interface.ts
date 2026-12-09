import { AdminLookupRow } from '../../api/geocoding/normalizer/address-normalizer';
import { OsmType, PlaceCandidate } from '../../api/geocoding/providers/geocoding.provider';

/** Types and constants of PlaceIndexRepository (geocoding.* and admin.* in the app database). */

/** Same tolerance as the golden check: waterfront points just outside the simplified official polygons. */
export const ADMIN_TOLERANCE_M = 250;

export type Province = AdminLookupRow & { bbox: [number, number, number, number] };

/** A row of geocoding.suggest(). */
export interface SuggestRow {
  osm_type: OsmType;
  osm_id: string;
  class: string;
  type: string;
  matched_name: string;
  names: Record<string, string>;
  lon: number;
  lat: number;
  postcode: string | null;
  score: number;
}

/** A name-index match, as the geocoding service uses it. */
export type PlaceSuggestion = PlaceCandidate & { score: number; postcode: string | null };

/** An OSM admin boundary and the engine's point for it. */
export interface RelationPoint {
  osmId: number;
  lat: number;
  lon: number;
}

/** A point inside an official unit, for an OSM relation. */
export interface UnitPointRow {
  osm_id: string;
  lon: number;
  lat: number;
}

/** The row of geocoding.index_info. */
export interface IndexInfoRow {
  built_at: Date;
  nominatim_data_updated: Date | null;
  places: number;
}

/** When the name index was built, from which Nominatim data, and how many places it holds. */
export interface IndexInfo {
  builtAt: string;
  nominatimDataUpdated: string | null;
  places: number;
}
