import { Module } from '@nestjs/common';

import { ApiKeysModule } from './api-keys/api-keys.module';
import { DatasetsModule } from './datasets/datasets.module';

/** The admin service's features (map-admin-service): /admin/v1/api-keys, /datasets, /pipeline. */
@Module({
  imports: [
    // --
    ApiKeysModule,
    DatasetsModule
  ]
})
export class AdminApiModule {}
