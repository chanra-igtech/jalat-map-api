import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import { promises as fs } from 'fs';
import { join } from 'path';

import { AdminEnv, CONFIG } from '../../common/config';
import { AppError, ErrorCode } from '../../common/errors';

const versionNotFound = () => new AppError(HttpStatus.NOT_FOUND, ErrorCode.NOT_FOUND, 'Version not found');

/** Read-only view of /map-data: versions, manifests, validation reports, pipeline history. */
@Injectable()
export class DatasetsService {
  constructor(@Inject(CONFIG) private readonly config: AdminEnv) {}

  private regionDir(region?: string) {
    return join(this.config.MAP_DATA_DIR, region ?? this.config.REGION);
  }

  private async readJson(path: string): Promise<Record<string, unknown> | null> {
    try {
      return JSON.parse(await fs.readFile(path, 'utf8'));
    } catch {
      return null;
    }
  }

  /** Published versions of a region, newest first, with the active one marked. */
  async list(region?: string) {
    const dir = this.regionDir(region);
    const active = await fs.realpath(join(dir, 'active')).then(p => p.split('/').pop()).catch(() => null);
    const names = await fs.readdir(join(dir, 'datasets')).catch(() => [] as string[]);
    const versions = [];
    for (const v of names.filter(n => !n.endsWith('.tmp'))) {
      const m = (await this.readJson(join(dir, 'datasets', v, 'manifest.json'))) as Record<string, any> | null;
      if (!m) continue;
      const val = (await this.readJson(join(dir, 'datasets', v, 'validation.json'))) as Record<string, any> | null;
      versions.push({
        version: v,
        active: v === active,
        publishedAt: m.published_at,
        osmTimestamp: m.osm_replication_timestamp,
        previousVersion: m.previous_version ?? null,
        tiles: { bytes: m.tiles?.bytes, tileCount: m.tiles?.tile_count, tool: `${m.tiles?.tool} ${m.tiles?.tool_version}` },
        routing: m.routing ? { bytes: m.routing.bytes, tool: `${m.routing.tool} ${m.routing.tool_version}`, profiles: Object.keys(m.routing.profiles ?? {}) } : null,
        validationPassed: val?.passed ?? null
      });
    }
    versions.sort((a, b) => String(b.publishedAt).localeCompare(String(a.publishedAt)));
    return { region: region ?? this.config.REGION, active, versions };
  }

  /** Manifest and validation report of one version. */
  async get(version: string, region?: string) {
    if (!/^[0-9A-Za-z._-]{1,40}$/.test(version) || version.startsWith('.')) throw versionNotFound();
    const base = join(this.regionDir(region), 'datasets', version);
    const manifest = await this.readJson(join(base, 'manifest.json'));
    if (!manifest) throw versionNotFound();
    return { manifest, validation: await this.readJson(join(base, 'validation.json')) };
  }

  /** Pipeline actions from history.log, newest first. */
  async history(region: string | undefined, limit: number) {
    const text = await fs.readFile(join(this.regionDir(region), 'history.log'), 'utf8').catch(() => '');
    return text
      .split('\n')
      .filter(Boolean)
      .map(line => {
        const [at, action, version, previous] = line.split('\t');
        return { at, action, version, previous: previous && previous !== '-' ? previous : null };
      })
      .reverse()
      .slice(0, limit);
  }
}
