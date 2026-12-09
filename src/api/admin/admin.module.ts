import { Module } from '@nestjs/common';

import { ApiKeysModule } from './api-keys/api-keys.module';
import { AdminCommonPlacesModule } from './common-places/common-places.module';
import { DatasetsModule } from './datasets/datasets.module';

/**
 * The admin API (map-admin-service, internal network only): /admin/v1/api-keys, /common-places, /datasets,
 * /pipeline. Every route needs the admin token.
 */
@Module({
  imports: [
    // --
    ApiKeysModule,
    AdminCommonPlacesModule,
    DatasetsModule
  ]
})
export class AdminApiModule {}
