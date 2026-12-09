import { DynamicModule, Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import Redis from 'ioredis';
import { DataSource } from 'typeorm';

import { ApiKeysModule } from '@api/api-keys/api-keys.module';
import { DatasetsModule } from '@api/datasets/datasets.module';
import { Probe } from '@api/health/health.dto';
import { HealthModule } from '@api/health/health.module';
import { AdminTokenGuard } from '@api/auth/admin-token.guard';
import { AdminEnv, DatasetService, InfraModule, REDIS } from '@common';
import { TypeOrmModule } from '@lib/typeorm';

/** map-admin-service: internal network only. API keys, datasets, pipeline history. */
@Module({})
export class AdminModule {
  static forRoot(config: AdminEnv): DynamicModule {
    return {
      module: AdminModule,
      imports: [
        InfraModule.forRoot(config),
        TypeOrmModule,
        ApiKeysModule,
        DatasetsModule,
        HealthModule.register({
          inject: [DataSource, REDIS, DatasetService],
          useFactory: (db: DataSource, redis: Redis, dataset: DatasetService): Probe[] => [
            { key: 'database', check: async () => void (await db.query('SELECT 1 FROM api.keys LIMIT 1')) },
            { key: 'redis', check: async () => void (await redis.ping()) },
            { key: 'dataset', check: async () => ({ version: (await dataset.manifest()).version }) }
          ]
        })
      ],
      providers: [{ provide: APP_GUARD, useClass: AdminTokenGuard }]
    };
  }
}
