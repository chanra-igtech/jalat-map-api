import { Global, Module } from '@nestjs/common';
import { TypeOrmModule as OrmModule } from '@nestjs/typeorm';

import { ENTITIES } from '@entities';
import { REPOSITORIES } from '@repositories';
import { TypeOrmConfigService } from './typeorm.service';

/**
 * Postgres through TypeORM, for every module of an app: the connection (DataSource), a
 * Repository<Entity> for each entity in src/entities, and the repositories in src/repositories. Raw SQL (PostGIS functions) goes through
 * BaseRepository.$runSQL on the same pool. Needs ConfigModule, which is global.
 */
@Global()
@Module({
  imports: [OrmModule.forRootAsync({ useClass: TypeOrmConfigService }), OrmModule.forFeature(ENTITIES)],
  providers: REPOSITORIES,
  exports: [OrmModule, ...REPOSITORIES]
})
export class TypeOrmModule {}
