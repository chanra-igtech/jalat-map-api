import { Inject, Injectable } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { createHmac, randomBytes } from 'crypto';
import Redis from 'ioredis';
import { DataSource, Repository } from 'typeorm';

import { REDIS } from '@common';
import { CONFIG, CommonEnv } from '@lib/config';
import { ApiKeyEntity } from '@entities';
import * as I from './interfaces/api-key.interface';

/** API keys in the api schema: generation, hashing, lookup (Redis-cached), rate counting, admin changes. */
@Injectable()
export class ApiKeyRepository {
  constructor(
    @InjectRepository(ApiKeyEntity) private readonly keys: Repository<ApiKeyEntity>,
    @InjectDataSource() private readonly db: DataSource,
    @Inject(REDIS) private readonly redis: Redis,
    @Inject(CONFIG) private readonly config: CommonEnv
  ) {}

  static generate(): string {
    return 'jmk_' + randomBytes(24).toString('base64url');
  }

  hash(key: string): string {
    return createHmac('sha256', this.config.API_KEY_PEPPER).update(key).digest('hex');
  }

  private cacheKey(hash: string) {
    return `apikey:${hash}`;
  }

  /** The key's record, or null if unknown. Cached for a minute; the admin service evicts on change. */
  async findByKey(key: string): Promise<I.ApiKeyRecord | null> {
    const hash = this.hash(key);
    try {
      const hit = await this.redis.get(this.cacheKey(hash));
      if (hit !== null) return hit === 'none' ? null : (JSON.parse(hit) as I.ApiKeyRecord);
    } catch {
      /* Redis down: fall through to the database */
    }
    const entity = await this.keys.findOneBy({ keyHash: hash });
    const record = entity ? I.toApiKeyRecord(entity) : null;
    this.redis.set(this.cacheKey(hash), record ? JSON.stringify(record) : 'none', 'EX', I.API_KEY_CACHE_TTL_S).catch(() => undefined);
    return record;
  }

  /**
   * Fixed one-minute window per key. Returns the count in the current window and the seconds left,
   * or null when Redis is unavailable (the request is then let through: fail open).
   */
  async countRequest(keyId: string): Promise<I.RateWindow | null> {
    const now = Date.now();
    const window = Math.floor(now / 60_000);
    const k = `ratelimit:${keyId}:${window}`;
    try {
      const [[, count]] = (await this.redis.multi().incr(k).expire(k, 70).exec()) as [[Error | null, number]];
      return { count, resetSeconds: Math.ceil(((window + 1) * 60_000 - now) / 1000) };
    } catch {
      return null;
    }
  }

  /** Records use at most every 5 minutes per key, so lookups stay read-only on the hot path. */
  async touch(keyId: string): Promise<void> {
    try {
      const fresh = await this.redis.set(`apikey-touch:${keyId}`, '1', 'EX', 300, 'NX');
      if (fresh) await this.keys.update({ id: keyId }, { lastUsedAt: () => 'now()' });
    } catch {
      /* best effort */
    }
  }

  // --- admin operations -------------------------------------------------------------------

  /** Creates api.keys if missing. Raw SQL: the table is owned here, and TypeORM never synchronizes. */
  async ensureSchema(): Promise<void> {
    await this.db.query(I.API_KEYS_SCHEMA);
  }

  async create(input: I.ApiKeyCreateInput): Promise<I.CreatedApiKey> {
    const key = ApiKeyRepository.generate();
    const { identifiers } = await this.keys.insert({
      name: input.name,
      prefix: key.slice(0, 10),
      keyHash: this.hash(key),
      scopes: input.scopes,
      rateLimitPerMinute: input.rateLimitPerMinute ?? undefined,
      allowedOrigins: input.allowedOrigins?.length ? input.allowedOrigins : null,
      expiresAt: toDate(input.expiresAt)
    });
    const entity = await this.keys.findOneByOrFail({ id: identifiers[0].id as string });
    return { key, record: I.toApiKeyRecord(entity) };
  }

  async list(): Promise<I.ApiKeyRecord[]> {
    const entities = await this.keys.find({ order: { createdAt: 'DESC' } });
    return entities.map(I.toApiKeyRecord);
  }

  async get(id: string): Promise<I.ApiKeyRecord | null> {
    const entity = await this.keys.findOneBy({ id });
    return entity ? I.toApiKeyRecord(entity) : null;
  }

  async update(id: string, patch: I.ApiKeyUpdateInput): Promise<I.ApiKeyRecord | null> {
    const set: QueryDeepPartial = {};
    if (patch.name !== undefined) set.name = patch.name;
    if (patch.scopes !== undefined) set.scopes = patch.scopes;
    if (patch.rateLimitPerMinute !== undefined) set.rateLimitPerMinute = patch.rateLimitPerMinute;
    if (patch.allowedOrigins !== undefined) set.allowedOrigins = patch.allowedOrigins?.length ? patch.allowedOrigins : null;
    if (patch.expiresAt !== undefined) set.expiresAt = toDate(patch.expiresAt);
    if (!Object.keys(set).length) return this.get(id);
    return this.changeAndEvict(id, set);
  }

  async revoke(id: string): Promise<I.ApiKeyRecord | null> {
    return this.changeAndEvict(id, { revokedAt: () => 'coalesce(revoked_at, now())' });
  }

  /** Applies the change, then evicts the cached lookup so it takes effect at once. */
  private async changeAndEvict(id: string, set: QueryDeepPartial): Promise<I.ApiKeyRecord | null> {
    const { affected } = await this.keys.update({ id }, set);
    if (!affected) return null;
    const entity = await this.keys.findOneByOrFail({ id });
    await this.evict(entity.keyHash);
    return I.toApiKeyRecord(entity);
  }

  /** The gateway's cached copy is deleted. */
  private async evict(hash: string): Promise<void> {
    await this.redis.del(this.cacheKey(hash)).catch(() => undefined);
  }
}

type QueryDeepPartial = Parameters<Repository<ApiKeyEntity>['update']>[1];

const toDate = (iso: string | null | undefined): Date | null => (iso ? new Date(iso) : null);
