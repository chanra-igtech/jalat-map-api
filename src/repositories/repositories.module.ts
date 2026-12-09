import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { ENTITIES } from '@entities';
import { ApiKeyRepository } from './api-key.repository';
import { PlaceIndexRepository } from './place-index.repository';

/**
 * Data access shared by the features: API keys (api schema) and the name index and official
 * admin boundaries built by the pipeline (entities in src/entities). Needs InfraModule (the
 * TypeORM connection, Redis, config), which is global.
 */
@Module({
  imports: [TypeOrmModule.forFeature(ENTITIES)],
  providers: [ApiKeyRepository, PlaceIndexRepository],
  exports: [ApiKeyRepository, PlaceIndexRepository]
})
export class RepositoriesModule {}
