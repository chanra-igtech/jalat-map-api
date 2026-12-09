import { Type } from 'class-transformer';
import { IsBoolean, IsInt, IsOptional, IsString, Max, Min, MinLength } from 'class-validator';

import { bool } from '@lib/config';

/** Postgres settings, validated by TypeOrmConfigService when the connection is set up. */
export class TypeOrmConfig {
  /** e.g. postgresql://jalat_map@app-db:5432/jalat_map */
  @IsString()
  @MinLength(10)
  DATABASE_URL: string;

  /** Replaces the password in DATABASE_URL (so the URL can stay in plain config and the password in a secret). */
  @IsOptional()
  @IsString()
  DATABASE_PASSWORD?: string;

  /** Connections per process (the gateway runs 2 replicas). */
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  DATABASE_POOL_MAX: number = 10;

  /** Queries running longer are cancelled by Postgres. */
  @Type(() => Number)
  @IsInt()
  @Min(100)
  @Max(600_000)
  DATABASE_STATEMENT_TIMEOUT_MS: number = 5_000;

  /** Log every SQL query (local debugging only). Errors are always logged. */
  @bool()
  @IsBoolean()
  DATABASE_LOGGING: boolean = false;
}

/** DATABASE_URL with DATABASE_PASSWORD put in, URL-encoded. */
export function databaseUrl(c: Pick<TypeOrmConfig, 'DATABASE_URL' | 'DATABASE_PASSWORD'>): string {
  if (!c.DATABASE_PASSWORD) return c.DATABASE_URL;
  const u = new URL(c.DATABASE_URL);
  u.password = encodeURIComponent(c.DATABASE_PASSWORD);
  return u.toString();
}
