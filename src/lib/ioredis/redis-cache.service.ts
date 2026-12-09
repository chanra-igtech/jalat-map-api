import { Inject, Injectable, Logger } from '@nestjs/common';
import { createHash } from 'crypto';
import Redis from 'ioredis';

import { CONFIG, ConfigDto } from '@lib/config';
import { cacheRequests } from '@lib/prometheus';
import { InjectIORedis } from './ioredis.decorator';

/**
 * Response cache in Redis. Best effort: when Redis is down, requests are computed and served
 * normally. Keys include the dataset version, so a publish or rollback starts a fresh cache.
 */
@Injectable()
export class RedisCacheService {
  private readonly log = new Logger('Cache');

  constructor(
    @InjectIORedis() private readonly redis: Redis,
    @Inject(CONFIG) private readonly config: ConfigDto & { CACHE_ENABLED?: boolean }
  ) {}

  static key(namespace: string, version: string, parts: unknown): string {
    const digest = createHash('sha256').update(JSON.stringify(parts)).digest('base64url').slice(0, 32);
    return `cache:${namespace}:${version}:${digest}`;
  }

  /** Returns [value, fromCache]. */
  async wrap<T>(namespace: string, key: string, ttlSeconds: number, compute: () => Promise<T>): Promise<[T, boolean]> {
    if (this.config.CACHE_ENABLED === false) return [await compute(), false];
    try {
      const hit = await this.redis.get(key);
      if (hit !== null) {
        cacheRequests.labels(namespace, 'hit').inc();
        return [JSON.parse(hit) as T, true];
      }
      cacheRequests.labels(namespace, 'miss').inc();
    } catch (e) {
      cacheRequests.labels(namespace, 'error').inc();
      this.log.warn(`cache read failed: ${(e as Error).message}`);
    }
    const value = await compute();
    this.redis.set(key, JSON.stringify(value), 'EX', ttlSeconds).catch(e => this.log.warn(`cache write failed: ${e.message}`));
    return [value, false];
  }
}
