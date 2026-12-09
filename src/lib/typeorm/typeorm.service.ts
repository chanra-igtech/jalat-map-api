import { Injectable } from '@nestjs/common';
import { TypeOrmModuleOptions, TypeOrmOptionsFactory } from '@nestjs/typeorm';

import { ENTITIES } from '@entities';
import { ConfigService } from '@lib/config';
import { databaseUrl, TypeOrmConfig } from './typeorm.dto';

/**
 * Connection options for Postgres (the app database), from the settings in typeorm.dto.ts.
 * The schemas belong to their owners (pipeline SQL, ApiKeyRepository.$ensureSchema), so TypeORM
 * never synchronizes or migrates.
 */
@Injectable()
export class TypeOrmConfigService implements TypeOrmOptionsFactory {
  constructor(private readonly configService: ConfigService) {}

  createTypeOrmOptions(): TypeOrmModuleOptions {
    const config = this.configService.validate('TypeOrmModule', TypeOrmConfig);
    return {
      type: 'postgres',
      url: databaseUrl(config),
      entities: ENTITIES,
      synchronize: false,
      migrationsRun: false,
      logging: config.DATABASE_LOGGING ? 'all' : ['error'],
      applicationName: 'jalat-map-api',
      retryAttempts: 10,
      retryDelay: 3_000,
      // Passed to the pg pool.
      extra: {
        max: config.DATABASE_POOL_MAX,
        idleTimeoutMillis: 30_000,
        connectionTimeoutMillis: 3_000,
        statement_timeout: config.DATABASE_STATEMENT_TIMEOUT_MS
      }
    };
  }
}
