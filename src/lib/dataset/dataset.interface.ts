/** manifest.json of a published dataset (written by the pipeline). */
export interface Manifest {
  version: string;
  region: string;
  region_name?: string;
  published_at: string;
  previous_version?: string | null;
  osm_replication_timestamp: string;
  tiles: {
    bounds: [number, number, number, number];
    center: [number, number, number];
    minzoom: number;
    maxzoom: number;
    languages: string[];
    vector_layers: string[];
    tile_count: number;
    bytes: number;
  };
  routing?: {
    tool: string;
    tool_version: string;
    profiles?: Record<string, { costing: string; costing_options: Record<string, unknown>; eta_factor?: number; notes?: string }>;
  } | null;
}
