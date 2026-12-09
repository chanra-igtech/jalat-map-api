import 'reflect-metadata';

import { Transform, Type } from 'class-transformer';
import { IsBoolean, IsIn, IsInt, IsNumber, IsOptional, IsString, IsUrl, Max, Min, MinLength } from 'class-validator';

/**
 * Environment variables, validated at start-up with class-validator. A default here is used
 * when the variable is unset; a property without one is required.
 */

export const bool = () => Transform(({ value }) => (typeof value === 'string' ? value === 'true' : value));
export const url = () => IsUrl({ require_tld: false, require_protocol: true });

/**
 * Settings shared by the gateway and the admin service. Each lib validates its own settings
 * (lib/typeorm/typeorm.dto.ts, lib/ioredis/ioredis.dto.ts), as in Jalat-Order-Service.
 */
export class ConfigDto {
  @IsIn(['development', 'production', 'test'])
  NODE_ENV: string = 'production';

  @IsIn(['error', 'warn', 'info', 'debug'])
  LOG_LEVEL: string = 'info';

  /** Region served (directory under MAP_DATA_DIR). */
  @IsString()
  REGION: string = 'cambodia';

  @IsString()
  MAP_DATA_DIR: string = '/map-data';

  /** Secret mixed into API-key hashes (HMAC-SHA256). Changing it invalidates every key. */
  @IsString()
  @MinLength(16)
  API_KEY_PEPPER: string;

  @bool()
  @IsBoolean()
  SWAGGER_ENABLED: boolean = true;

  /** When both are set, the Swagger UI needs HTTP basic auth. */
  @IsOptional()
  @IsString()
  SWAGGER_USER?: string;

  @IsOptional()
  @IsString()
  SWAGGER_PASSWORD?: string;
}

export class GatewayConfigDto extends ConfigDto {
  @Type(() => Number)
  @IsInt()
  PORT: number = 3000;

  /** Public base URL of the edge (tiles, styles): used in metadata responses. */
  @url()
  PUBLIC_URL: string;

  /** The edge's style list, read from inside the network. */
  @url()
  STYLES_INDEX_URL: string = 'http://nginx:8080/styles/index.json';

  @url()
  NOMINATIM_URL: string = 'http://nominatim:8080';

  @url()
  VALHALLA_URL: string = 'http://valhalla:8002';

  @url()
  VROOM_URL: string = 'http://vroom:3000';

  @url()
  MARTIN_URL: string = 'http://martin:3000';

  /** ISO country codes Nominatim searches are limited to. */
  @IsString()
  GEOCODER_COUNTRY_CODES: string = 'kh';

  @Type(() => Number)
  @IsInt()
  @Min(500)
  @Max(60000)
  UPSTREAM_TIMEOUT_MS: number = 10000;

  /** VROOM solves can take up to its own time limit; give it longer. */
  @Type(() => Number)
  @IsInt()
  @Min(1000)
  @Max(120000)
  OPTIMIZATION_TIMEOUT_MS: number = 20000;

  @bool()
  @IsBoolean()
  CACHE_ENABLED: boolean = true;

  /** Overrides the dataset's eta_factor (duration multiplier) per profile, e.g. 1.25. */
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0.5)
  @Max(3)
  ETA_FACTOR_CAR?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0.5)
  @Max(3)
  ETA_FACTOR_MOTORCYCLE?: number;
}

export class AdminConfigDto extends ConfigDto {
  @Type(() => Number)
  @IsInt()
  PORT: number = 3001;

  /** Bearer token for every admin endpoint. */
  @IsString()
  @MinLength(24)
  ADMIN_TOKEN: string;

  /** How often the common places are copied from the User Service (seconds). */
  @Type(() => Number)
  @IsInt()
  @Min(60)
  @Max(86_400)
  COMMON_PLACES_SYNC_INTERVAL_S: number = 300;
}
