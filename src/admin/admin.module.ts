import { DynamicModule, Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import Redis from 'ioredis';
import { Pool } from 'pg';

import { ApiKeysModule } from '../api/api-keys/api-keys.module';
import { DatasetsModule } from '../api/datasets/datasets.module';
import { Probe } from '../api/health/health.dto';
import { HealthModule } from '../api/health/health.module';
import { AdminTokenGuard } from '../auth/admin-token.guard';
import { AdminEnv } from '../common/config';
import { DatasetService, InfraModule, PG_POOL, REDIS } from '../common/infra';

/** map-admin-service: internal network only. API keys, datasets, pipeline history. */
@Module({})
export class AdminModule {
  static forRoot(config: AdminEnv): DynamicModule {
    return {
      module: AdminModule,
      imports: [
        InfraModule.forRoot(config),
        ApiKeysModule,
        DatasetsModule,
        HealthModule.register({
          inject: [PG_POOL, REDIS, DatasetService],
          useFactory: (pool: Pool, redis: Redis, dataset: DatasetService): Probe[] => [
            { key: 'database', check: async () => void (await pool.query('SELECT 1 FROM api.keys LIMIT 1')) },
            { key: 'redis', check: async () => void (await redis.ping()) },
            { key: 'dataset', check: async () => ({ version: (await dataset.manifest()).version }) }
          ]
        })
      ],
      providers: [{ provide: APP_GUARD, useClass: AdminTokenGuard }]
    };
  }
}
