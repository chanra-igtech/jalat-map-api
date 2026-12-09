import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import Redis from 'ioredis';
import { DataSource } from 'typeorm';

import { ApiKeyGuard, Upstream } from '@common';
import { CONFIG, ConfigModule, GatewayConfigDto } from '@lib/config';
import { GEOCODING_PROVIDER, GeocodingProvider } from '@api/client/geocoding/providers/geocoding.provider';
import { GeocodingModule } from '@api/client/geocoding/geocoding.module';
import { FreshnessMetrics } from '@api/health/freshness.metrics';
import { Probe } from '@api/health/health.dto';
import { HealthModule } from '@api/health/health.module';
import {
  OPTIMIZATION_PROVIDER,
  OptimizationProvider,
  ROUTING_PROVIDER,
  RoutingProvider
} from '@api/client/routing/providers/routing.provider';
import { RoutingModule } from '@api/client/routing/routing.module';
import { DatasetModule, DatasetService } from '@lib/dataset';
import { IOREDIS_TOKEN, IORedisModule } from '@lib/ioredis';
import { TypeOrmModule } from '@lib/typeorm';

import { ClientApiModule } from './api/client/client.module';

/**
 * map-api-gateway (main.ts): the public API. Features live in src/api/<feature>; engines sit behind
 * GeocodingProvider / RoutingProvider / OptimizationProvider, so an engine can be replaced by
 * writing another adapter. Every /api route needs an API key (ApiKeyGuard, global).
 */
@Module({
  imports: [
    ConfigModule.forRoot(GatewayConfigDto),
    IORedisModule,
    TypeOrmModule,
    DatasetModule,
    ClientApiModule,
    // For FreshnessMetrics (Nominatim data age); ClientApiModule does not re-export its features.
    GeocodingModule,
    HealthModule.register({
      imports: [GeocodingModule, RoutingModule],
      inject: [DataSource, IOREDIS_TOKEN, DatasetService, GEOCODING_PROVIDER, ROUTING_PROVIDER, OPTIMIZATION_PROVIDER, CONFIG],
      useFactory: (
        db: DataSource,
        redis: Redis,
        dataset: DatasetService,
        geocoder: GeocodingProvider,
        router: RoutingProvider,
        optimizer: OptimizationProvider,
        cfg: GatewayConfigDto
      ): Probe[] => {
        const martin = new Upstream('martin', cfg.MARTIN_URL, { timeoutMs: 3000 });
        return [
          { key: 'database', check: async () => void (await db.query('SELECT 1')) },
          { key: 'redis', check: async () => void (await redis.ping()) },
          { key: 'dataset', check: async () => ({ version: (await dataset.manifest()).version }) },
          {
            key: 'nominatim',
            check: async () => {
              const s = await geocoder.status();
              if (!s.ok) throw new Error(s.detail ?? 'not ready');
              return { dataUpdated: s.dataUpdated };
            }
          },
          { key: 'valhalla', check: async () => ({ version: (await router.status()).version }) },
          { key: 'vroom', check: async () => ({ version: (await optimizer.status()).version }) },
          { key: 'martin', check: async () => void (await martin.get<unknown>('/health')) }
        ];
      }
    })
  ],
  providers: [{ provide: APP_GUARD, useClass: ApiKeyGuard }, FreshnessMetrics]
})
export class ApplicationModule {}
