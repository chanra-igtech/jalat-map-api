import { Global, Module } from '@nestjs/common';
import { TypeOrmModule as OrmModule } from '@nestjs/typeorm';

import { ENTITIES } from '@entities';
import { TypeOrmConfigService } from './typeorm.service';

/**
 * Postgres through TypeORM, for every module of an app: the connection (DataSource) and a
 * Repository<Entity> for each entity in src/entities. Raw SQL (PostGIS functions) goes through
 * DataSource.query on the same pool. Needs InfraModule (CONFIG), which is global.
 */
@Global()
@Module({
  imports: [OrmModule.forRootAsync({ useClass: TypeOrmConfigService }), OrmModule.forFeature(ENTITIES)],
  exports: [OrmModule]
})
export class TypeOrmModule {}
