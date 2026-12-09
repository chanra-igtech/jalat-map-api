import { ApiKeyEntity } from '@entities';

/** Types, SQL and helpers of ApiKeyRepository (api.keys, see ApiKeyEntity). */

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

/** Entity → API record (dates as ISO strings, no hash). */
export const toApiKeyRecord = (e: ApiKeyEntity): ApiKeyRecord => ({
  id: e.id,
  name: e.name,
  prefix: e.prefix,
  scopes: e.scopes as Scope[],
  rateLimitPerMinute: e.rateLimitPerMinute,
  allowedOrigins: e.allowedOrigins,
  createdAt: e.createdAt.toISOString(),
  expiresAt: e.expiresAt?.toISOString() ?? null,
  revokedAt: e.revokedAt?.toISOString() ?? null,
  lastUsedAt: e.lastUsedAt?.toISOString() ?? null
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
