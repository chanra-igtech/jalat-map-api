import { Inject, Injectable } from '@nestjs/common';
import { createHmac, randomBytes } from 'crypto';
import Redis from 'ioredis';
import { Pool } from 'pg';

import { CONFIG, CommonEnv } from '../common/config';
import { PG_POOL, REDIS } from '../common/infra';
import * as I from './interfaces/api-key.interface';

/** API keys in the api schema: generation, hashing, lookup (Redis-cached), rate counting, admin changes. */
@Injectable()
export class ApiKeyRepository {
  constructor(
    @Inject(PG_POOL) private readonly pool: Pool,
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
    const { rows } = await this.pool.query<I.ApiKeyRow>(`SELECT ${I.API_KEY_COLUMNS} FROM api.keys WHERE key_hash = $1`, [hash]);
    const record = rows[0] ? I.toApiKeyRecord(rows[0]) : null;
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
      if (fresh) await this.pool.query('UPDATE api.keys SET last_used_at = now() WHERE id = $1', [keyId]);
    } catch {
      /* best effort */
    }
  }

  // --- admin operations -------------------------------------------------------------------

  async ensureSchema(): Promise<void> {
    await this.pool.query(I.API_KEYS_SCHEMA);
  }

  async create(input: I.ApiKeyCreateInput): Promise<I.CreatedApiKey> {
    const key = ApiKeyRepository.generate();
    const { rows } = await this.pool.query<I.ApiKeyRow>(
      `INSERT INTO api.keys (name, prefix, key_hash, scopes, rate_limit_per_minute, allowed_origins, expires_at)
       VALUES ($1, $2, $3, $4, coalesce($5, 600), $6, $7) RETURNING ${I.API_KEY_COLUMNS}`,
      [
        input.name,
        key.slice(0, 10),
        this.hash(key),
        input.scopes,
        input.rateLimitPerMinute ?? null,
        input.allowedOrigins?.length ? input.allowedOrigins : null,
        input.expiresAt ?? null
      ]
    );
    return { key, record: I.toApiKeyRecord(rows[0]) };
  }

  async list(): Promise<I.ApiKeyRecord[]> {
    const { rows } = await this.pool.query<I.ApiKeyRow>(`SELECT ${I.API_KEY_COLUMNS} FROM api.keys ORDER BY created_at DESC`);
    return rows.map(I.toApiKeyRecord);
  }

  async get(id: string): Promise<I.ApiKeyRecord | null> {
    const { rows } = await this.pool.query<I.ApiKeyRow>(`SELECT ${I.API_KEY_COLUMNS} FROM api.keys WHERE id = $1`, [id]);
    return rows[0] ? I.toApiKeyRecord(rows[0]) : null;
  }

  async update(
    id: string,
    patch: I.ApiKeyUpdateInput
  ): Promise<I.ApiKeyRecord | null> {
    const sets: string[] = [];
    const args: unknown[] = [id];
    const set = (column: string, value: unknown) => {
      args.push(value);
      sets.push(`${column} = $${args.length}`);
    };
    if (patch.name !== undefined) set('name', patch.name);
    if (patch.scopes !== undefined) set('scopes', patch.scopes);
    if (patch.rateLimitPerMinute !== undefined) set('rate_limit_per_minute', patch.rateLimitPerMinute);
    if (patch.allowedOrigins !== undefined) set('allowed_origins', patch.allowedOrigins?.length ? patch.allowedOrigins : null);
    if (patch.expiresAt !== undefined) set('expires_at', patch.expiresAt);
    if (!sets.length) return this.get(id);
    const { rows } = await this.pool.query<I.ApiKeyRowWithHash>(
      `UPDATE api.keys SET ${sets.join(', ')} WHERE id = $1 RETURNING ${I.API_KEY_COLUMNS}, key_hash`,
      args
    );
    if (!rows[0]) return null;
    await this.evict(rows[0].key_hash);
    return I.toApiKeyRecord(rows[0]);
  }

  async revoke(id: string): Promise<I.ApiKeyRecord | null> {
    const { rows } = await this.pool.query<I.ApiKeyRowWithHash>(
      `UPDATE api.keys SET revoked_at = coalesce(revoked_at, now()) WHERE id = $1 RETURNING ${I.API_KEY_COLUMNS}, key_hash`,
      [id]
    );
    if (!rows[0]) return null;
    await this.evict(rows[0].key_hash);
    return I.toApiKeyRecord(rows[0]);
  }

  /** Changes take effect at once: the gateway's cached copy is deleted. */
  private async evict(hash: string): Promise<void> {
    await this.redis.del(this.cacheKey(hash)).catch(() => undefined);
  }
}
