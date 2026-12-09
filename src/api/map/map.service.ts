import { Inject, Injectable } from '@nestjs/common';

import { CONFIG, GatewayEnv } from '../../common/config';
import { ApiResult } from '../../common/envelope';
import { DatasetService } from '../../common/infra';
import { Upstream } from '../../common/upstream';
import { PlaceIndexRepository } from '../../repositories/place-index.repository';

export interface StyleInfo {
  id: string;
  name: string;
  base: string;
  language: 'km' | 'en' | 'bilingual';
  url: string;
}

export const STYLES_UPSTREAM = Symbol('STYLES_UPSTREAM');

@Injectable()
export class MapService {
  private styles?: { at: number; list: StyleInfo[] };

  constructor(
    @Inject(STYLES_UPSTREAM) private readonly edge: Upstream,
    private readonly dataset: DatasetService,
    private readonly index: PlaceIndexRepository,
    @Inject(CONFIG) private readonly config: GatewayEnv
  ) {}

  /** The edge's style list (MapLibre style URLs), cached for a minute. */
  async listStyles(language?: string): Promise<ApiResult<StyleInfo[]>> {
    if (!this.styles || Date.now() - this.styles.at > 60_000) {
      const body = await this.edge.get<{ styles: StyleInfo[] }>('');
      this.styles = { at: Date.now(), list: body.styles };
    }
    const version = (await this.dataset.manifest()).version;
    return new ApiResult(language ? this.styles.list.filter(s => s.language === language) : this.styles.list, { datasetVersion: version });
  }

  async metadata() {
    const m = await this.dataset.manifest();
    const index = await this.index.indexInfo().catch(() => null);
    const base = this.config.PUBLIC_URL.replace(/\/$/, '');
    return new ApiResult(
      {
        region: m.region,
        regionName: m.region_name ?? m.region,
        datasetVersion: m.version,
        previousVersion: m.previous_version ?? null,
        publishedAt: m.published_at,
        osmTimestamp: m.osm_replication_timestamp,
        bounds: m.tiles.bounds,
        center: { lon: m.tiles.center[0], lat: m.tiles.center[1], zoom: m.tiles.center[2] },
        minZoom: m.tiles.minzoom,
        maxZoom: m.tiles.maxzoom,
        tiles: {
          tileJsonUrl: `${base}/tiles/${m.region}`,
          urlTemplate: `${base}/tiles/${m.region}/{z}/{x}/{y}`,
          stylesUrl: `${base}/styles/index.json`,
          languages: m.tiles.languages,
          vectorLayers: m.tiles.vector_layers,
          tileCount: m.tiles.tile_count
        },
        routing: m.routing
          ? { engine: `${m.routing.tool} ${m.routing.tool_version}`, profiles: Object.keys(m.routing.profiles ?? {}) }
          : null,
        geocoding: index ? { nameIndexBuiltAt: index.builtAt, nominatimDataUpdated: index.nominatimDataUpdated, indexedPlaces: index.places } : null,
        attribution: ['© OpenStreetMap contributors (ODbL)', 'Administrative boundaries: OCHA COD-AB Cambodia (CC BY-IGO 3.0)']
      },
      { datasetVersion: m.version }
    );
  }
}
