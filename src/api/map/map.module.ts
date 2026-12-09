import { Module } from '@nestjs/common';

import { Upstream } from '@common';
import { CONFIG, GatewayConfigDto } from '@lib/config';
import { MapController } from './map.controller';
import { MapService, STYLES_UPSTREAM } from './map.service';

/** /map/styles and /map/metadata. */
@Module({
  controllers: [MapController],
  providers: [
    MapService,
    {
      provide: STYLES_UPSTREAM,
      inject: [CONFIG],
      useFactory: (config: GatewayConfigDto) => new Upstream('edge', config.STYLES_INDEX_URL, { timeoutMs: 3000 })
    }
  ]
})
export class MapModule {}
