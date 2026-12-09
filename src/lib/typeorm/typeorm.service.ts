import { Inject, Injectable } from '@nestjs/common';
import { TypeOrmModuleOptions, TypeOrmOptionsFactory } from '@nestjs/typeorm';

import { CONFIG, CommonEnv } from '@common';
import { ENTITIES } from '@entities';

/**
 * Connection options for Postgres (the app database). DATABASE_URL and DATABASE_PASSWORD are
 * validated in common/config.ts. The schemas belong to their owners (pipeline SQL,
 * ApiKeyRepository.ensureSchema), so TypeORM never synchronizes or migrates.
 */
@Injectable()
export class TypeOrmConfigService implements TypeOrmOptionsFactory {
  constructor(@Inject(CONFIG) private readonly config: CommonEnv) {}

  createTypeOrmOptions(): TypeOrmModuleOptions {
    return {
      type: 'postgres',
      url: this.config.DATABASE_URL,
      entities: ENTITIES,
      synchronize: false,
      migrationsRun: false,
      logging: ['error'],
      applicationName: 'jalat-map-api',
      retryAttempts: 10,
      retryDelay: 3_000,
      // Passed to the pg pool.
      extra: {
        max: 10,
        idleTimeoutMillis: 30_000,
        connectionTimeoutMillis: 3_000,
        statement_timeout: 5_000
      }
    };
  }
}
