import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ScheduleModule } from '@nestjs/schedule';
import Redis from 'ioredis';
import { DataSource } from 'typeorm';

import { AdminTokenGuard } from '@common';
import { AdminConfigDto, ConfigModule } from '@lib/config';
import { Probe } from '@api/health/health.dto';
import { HealthModule } from '@api/health/health.module';
import { DatasetModule, DatasetService } from '@lib/dataset';
import { IOREDIS_TOKEN, IORedisModule } from '@lib/ioredis';
import { TypeOrmModule } from '@lib/typeorm';
import { UserDbModule } from '@lib/user-db';

import { ApiModule } from './api/api.module';

/** map-admin-service (main-admin.ts): internal network only. API keys, datasets, pipeline history. */
@Module({
  imports: [
    ConfigModule.forRoot(AdminConfigDto),
    IORedisModule,
    TypeOrmModule,
    DatasetModule,
    UserDbModule,
    ScheduleModule.forRoot(),
    ApiModule.forAdmin(),
    HealthModule.register({
      inject: [DataSource, IOREDIS_TOKEN, DatasetService],
      useFactory: (db: DataSource, redis: Redis, dataset: DatasetService): Probe[] => [
        { key: 'database', check: async () => void (await db.query('SELECT 1 FROM api.keys LIMIT 1')) },
        { key: 'redis', check: async () => void (await redis.ping()) },
        { key: 'dataset', check: async () => ({ version: (await dataset.manifest()).version }) }
      ]
    })
  ],
  providers: [{ provide: APP_GUARD, useClass: AdminTokenGuard }]
})
export class AdminApplicationModule {}
