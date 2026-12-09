/** Types, SQL and helpers of ApiKeyRepository (api.keys). */

export const SCOPES = ['map', 'geocoding', 'routing', 'optimization'] as const;
export type Scope = (typeof SCOPES)[number];

export interface ApiKeyRecord {
  id: string;
  name: string;
  prefix: string;
  scopes: Scope[];
  rateLimitPerMinute: number;
  allowedOrigins: string[] | null;
  createdAt: string;
  expiresAt: string | null;
  revokedAt: string | null;
  lastUsedAt: string | null;
}

/** Owned by the admin service, which creates it at start; the gateway only reads it. */
export const API_KEYS_SCHEMA = `
CREATE SCHEMA IF NOT EXISTS api;
CREATE TABLE IF NOT EXISTS api.keys (
  id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name                  text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 100),
  prefix                text NOT NULL,                 -- first characters, to recognise a key in lists
  key_hash              text NOT NULL UNIQUE,          -- HMAC-SHA256(pepper, key), hex; the key itself is never stored
  scopes                text[] NOT NULL CHECK (scopes <@ ARRAY['map','geocoding','routing','optimization']),
  rate_limit_per_minute integer NOT NULL DEFAULT 600 CHECK (rate_limit_per_minute > 0),
  allowed_origins       text[],                        -- browser keys: only these Origins may use the key
  created_at            timestamptz NOT NULL DEFAULT now(),
  expires_at            timestamptz,
  revoked_at            timestamptz,
  last_used_at          timestamptz
);`;

export const API_KEY_COLUMNS = `id, name, prefix, scopes, rate_limit_per_minute, allowed_origins, created_at, expires_at, revoked_at, last_used_at`;

export interface ApiKeyRow {
  id: string;
  name: string;
  prefix: string;
  scopes: Scope[];
  rate_limit_per_minute: number;
  allowed_origins: string[] | null;
  created_at: Date;
  expires_at: Date | null;
  revoked_at: Date | null;
  last_used_at: Date | null;
}

/** Row returned by UPDATE … RETURNING, with the hash needed to evict the cached lookup. */
export type ApiKeyRowWithHash = ApiKeyRow & { key_hash: string };

/** Database row → API record (dates as ISO strings). */
export const toApiKeyRecord = (r: ApiKeyRow): ApiKeyRecord => ({
  id: r.id,
  name: r.name,
  prefix: r.prefix,
  scopes: r.scopes,
  rateLimitPerMinute: r.rate_limit_per_minute,
  allowedOrigins: r.allowed_origins,
  createdAt: r.created_at.toISOString(),
  expiresAt: r.expires_at?.toISOString() ?? null,
  revokedAt: r.revoked_at?.toISOString() ?? null,
  lastUsedAt: r.last_used_at?.toISOString() ?? null
});

/** Seconds a key lookup stays in Redis. The admin service evicts on change. */
export const API_KEY_CACHE_TTL_S = 60;

/** POST /admin/v1/api-keys */
export interface ApiKeyCreateInput {
  name: string;
  scopes: Scope[];
  rateLimitPerMinute?: number;
  allowedOrigins?: string[] | null;
  expiresAt?: string | null;
}

/** PATCH /admin/v1/api-keys/:id: only the fields given change. */
export type ApiKeyUpdateInput = Partial<{
  name: string;
  scopes: Scope[];
  rateLimitPerMinute: number;
  allowedOrigins: string[] | null;
  expiresAt: string | null;
}>;

/** Requests in the current one-minute window of a key, and the seconds until it resets. */
export interface RateWindow {
  count: number;
  resetSeconds: number;
}

/** A new key: shown once, only its hash is stored. */
export interface CreatedApiKey {
  key: string;
  record: ApiKeyRecord;
}
