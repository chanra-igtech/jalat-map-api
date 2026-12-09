import { Module } from '@nestjs/common';

import { ApiKeyRepository } from './api-key.repository';
import { PlaceIndexRepository } from './place-index.repository';

/**
 * Data access shared by the features: API keys (api schema) and the name index and official
 * admin boundaries built by the pipeline. Needs InfraModule (Postgres, Redis, config), which is global.
 */
@Module({
  providers: [ApiKeyRepository, PlaceIndexRepository],
  exports: [ApiKeyRepository, PlaceIndexRepository]
})
export class RepositoriesModule {}
