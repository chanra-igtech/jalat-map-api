import { DynamicModule, Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import Redis from 'ioredis';
import { DataSource } from 'typeorm';

import { GeocodingModule } from '@api/geocoding/geocoding.module';
import { GeocodingProvider, GEOCODING_PROVIDER } from '@api/geocoding/providers/geocoding.provider';
import { Probe } from '@api/health/health.dto';
import { HealthModule } from '@api/health/health.module';
import { MapModule } from '@api/map/map.module';
import {
  OPTIMIZATION_PROVIDER,
  OptimizationProvider,
  ROUTING_PROVIDER,
  RoutingProvider
} from '@api/routing/providers/routing.provider';
import { RoutingModule } from '@api/routing/routing.module';
import { ApiKeyGuard } from '@api/auth/api-key.guard';
import { DatasetService, InfraModule, REDIS, Upstream } from '@common';
import { CONFIG, GatewayEnv, ConfigModule } from '@lib/config';
import { TypeOrmModule } from '@lib/typeorm';
import { RepositoriesModule } from '@repositories';
import { FreshnessMetrics } from './freshness.metrics';

/**
 * map-api-gateway: the public API. Features live in src/api/<feature>; engines sit behind
 * GeocodingProvider / RoutingProvider / OptimizationProvider, so an engine can be replaced by
 * writing another adapter. Every /api route needs an API key (ApiKeyGuard, global).
 */
@Module({})
export class GatewayModule {
  static forRoot(config: GatewayEnv): DynamicModule {
    return {
      module: GatewayModule,
      imports: [
        ConfigModule.forRoot(config),
        InfraModule,
        TypeOrmModule,
        RepositoriesModule,
        MapModule,
        GeocodingModule,
        RoutingModule,
        HealthModule.register({
          imports: [GeocodingModule, RoutingModule],
          inject: [DataSource, REDIS, DatasetService, GEOCODING_PROVIDER, ROUTING_PROVIDER, OPTIMIZATION_PROVIDER, CONFIG],
          useFactory: (
            db: DataSource,
            redis: Redis,
            dataset: DatasetService,
            geocoder: GeocodingProvider,
            router: RoutingProvider,
            optimizer: OptimizationProvider,
            cfg: GatewayEnv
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
    };
  }
}
