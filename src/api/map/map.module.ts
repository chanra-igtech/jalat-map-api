import { Module } from '@nestjs/common';

import { CONFIG, GatewayEnv } from '../../common/config';
import { Upstream } from '../../common/upstream';
import { RepositoriesModule } from '../../repositories/repositories.module';
import { MapController } from './map.controller';
import { MapService, STYLES_UPSTREAM } from './map.service';

/** /map/styles and /map/metadata. */
@Module({
  imports: [RepositoriesModule],
  controllers: [MapController],
  providers: [
    MapService,
    {
      provide: STYLES_UPSTREAM,
      inject: [CONFIG],
      useFactory: (config: GatewayEnv) => new Upstream('edge', config.STYLES_INDEX_URL, { timeoutMs: 3000 })
    }
  ]
})
export class MapModule {}
