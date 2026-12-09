import { HttpStatus, Inject, Injectable, Logger, OnApplicationBootstrap, OnModuleInit } from '@nestjs/common';
import { SchedulerRegistry } from '@nestjs/schedule';
import { Pool } from 'pg';

import { AppError, ErrorCode } from '@common';
import { CommonPlaceSyncEntity } from '@entities';
import { AdminConfigDto, CONFIG } from '@lib/config';
import { DatasetService } from '@lib/dataset';
import { commonPlacesSync } from '@lib/prometheus';
import { InjectUserDb } from '@lib/user-db';
import { CommonPlaceRepository } from '@repositories';
import { CommonPlaceSyncRecord, CommonPlacesStatus } from './common-places.dto';
import { SOURCE_QUERY, SourceRow, checkSourceRows, dropsTooMany, placesVersion } from './common-places.source';

/** The map's extent is widened by this much (degrees) for the point check. */
const BOUNDS_MARGIN_DEG = 0.1;
const FIRST_RUN_DELAY_MS = 15_000;

const toRecord = (s: CommonPlaceSyncEntity): CommonPlaceSyncRecord => ({
  id: String(s.id),
  trigger: s.trigger,
  status: s.status,
  startedAt: s.startedAt.toISOString(),
  finishedAt: s.finishedAt?.toISOString() ?? null,
  fetched: s.fetched,
  inserted: s.inserted,
  updated: s.updated,
  deleted: s.deleted,
  skipped: s.skipped,
  version: s.version,
  error: s.error
});

/**
 * Copies Jalat's common places from the User Service ("ZoneCommonPlaces", read-only) into
 * places.common_places, every COMMON_PLACES_SYNC_INTERVAL_S and on demand. Only places with a
 * point inside the map are kept. A run that would drop more than half of the stored places is
 * refused unless forced, so a wrong USER_DB_URL or an empty table cannot wipe the layer.
 */
@Injectable()
export class AdminCommonPlacesService implements OnModuleInit, OnApplicationBootstrap {
  private readonly log = new Logger('CommonPlaces');
  private running?: Promise<CommonPlaceSyncRecord>;

  constructor(
    private readonly places: CommonPlaceRepository,
    private readonly dataset: DatasetService,
    private readonly scheduler: SchedulerRegistry,
    @InjectUserDb() private readonly userDb: Pool | null,
    @Inject(CONFIG) private readonly config: AdminConfigDto
  ) {}

  async onModuleInit() {
    await this.places.$ensureSchema();
  }

  onApplicationBootstrap() {
    commonPlacesSync.enabled.set(this.userDb ? 1 : 0);
    if (!this.userDb) return;
    const run = () => void this.sync('schedule').catch(() => undefined);
    this.scheduler.addTimeout('common-places-first-sync', setTimeout(run, FIRST_RUN_DELAY_MS));
    this.scheduler.addInterval('common-places-sync', setInterval(run, this.config.COMMON_PLACES_SYNC_INTERVAL_S * 1000));
  }

  async status(): Promise<CommonPlacesStatus> {
    const [count, version, history] = await Promise.all([this.places.$count(), this.places.$version(), this.places.$syncHistory(10)]);
    return { enabled: !!this.userDb, intervalSeconds: this.config.COMMON_PLACES_SYNC_INTERVAL_S, count, version, history: history.map(toRecord) };
  }

  /** One run. A second call while a run is going is refused (manual) or skipped (schedule). */
  sync(trigger: 'schedule' | 'manual', force = false): Promise<CommonPlaceSyncRecord> {
    if (!this.userDb) {
      throw new AppError(HttpStatus.SERVICE_UNAVAILABLE, ErrorCode.SYNC_DISABLED, 'The common places sync is off: USER_DB_URL is not configured');
    }
    if (this.running) {
      if (trigger === 'schedule') return this.running;
      throw new AppError(HttpStatus.CONFLICT, ErrorCode.SYNC_IN_PROGRESS, 'A common places sync is already running');
    }
    this.running = this.run(this.userDb, trigger, force).finally(() => (this.running = undefined));
    return this.running;
  }

  private async run(userDb: Pool, trigger: 'schedule' | 'manual', force: boolean): Promise<CommonPlaceSyncRecord> {
    const id = await this.places.$startSync(trigger);
    let result: Partial<CommonPlaceSyncEntity>;
    try {
      const [x1, y1, x2, y2] = (await this.dataset.manifest()).tiles.bounds;
      const m = BOUNDS_MARGIN_DEG;
      const { rows } = await userDb.query<SourceRow>(SOURCE_QUERY);
      const { places, skipped } = checkSourceRows(rows, [x1 - m, y1 - m, x2 + m, y2 + m]);
      const version = placesVersion(places);
      const current = await this.places.$count();
      if (!force && dropsTooMany(current, places.length)) {
        result = {
          status: 'refused',
          fetched: rows.length,
          skipped,
          version,
          error: `would drop the layer from ${current} to ${places.length} places; check the source, or sync with force=true`
        };
      } else {
        const changes = await this.places.$replaceAll(places);
        result = { status: 'ok', fetched: rows.length, ...changes, skipped, version, error: null };
        commonPlacesSync.places.set(places.length);
        commonPlacesSync.skipped.reset();
        for (const [reason, n] of Object.entries(skipped)) commonPlacesSync.skipped.labels(reason).set(n);
      }
    } catch (e) {
      result = { status: 'failed', error: (e as Error).message.slice(0, 1000) };
    }
    await this.places.$finishSync(id, result);
    commonPlacesSync.lastRun.labels(result.status!).set(Date.now() / 1000);
    const summary = `${result.status}: fetched ${result.fetched ?? 0}, +${result.inserted ?? 0} ~${result.updated ?? 0} -${result.deleted ?? 0}, skipped ${JSON.stringify(result.skipped ?? {})}`;
    if (result.status === 'ok') this.log.log(`sync ${summary}`);
    else this.log.warn(`sync ${summary}${result.error ? ` (${result.error})` : ''}`);
    const [record] = (await this.places.$syncHistory(10)).filter(s => String(s.id) === id);
    return toRecord(record);
  }
}
