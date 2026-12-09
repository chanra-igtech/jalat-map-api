import { Module } from '@nestjs/common';

import { CONFIG, GatewayEnv } from '../../common/config';
import { Upstream } from '../../common/upstream';
import { OPTIMIZATION_PROVIDER, ROUTING_PROVIDER } from './providers/routing.provider';
import { ValhallaAdapter } from './providers/valhalla.adapter';
import { VroomAdapter } from './providers/vroom.adapter';
import { RoutingController } from './routing.controller';
import { RoutingService } from './routing.service';

/**
 * /routing/route, /matrix, /optimize. Engines sit behind ROUTING_PROVIDER (Valhalla) and
 * OPTIMIZATION_PROVIDER (VROOM); both are exported for health probes.
 */
@Module({
  controllers: [RoutingController],
  providers: [
    RoutingService,
    {
      provide: ROUTING_PROVIDER,
      inject: [CONFIG],
      useFactory: (config: GatewayEnv) =>
        new ValhallaAdapter(new Upstream('valhalla', config.VALHALLA_URL, { timeoutMs: config.UPSTREAM_TIMEOUT_MS }))
    },
    {
      provide: OPTIMIZATION_PROVIDER,
      inject: [CONFIG],
      useFactory: (config: GatewayEnv) =>
        new VroomAdapter(new Upstream('vroom', config.VROOM_URL, { timeoutMs: config.UPSTREAM_TIMEOUT_MS }), config.OPTIMIZATION_TIMEOUT_MS)
    }
  ],
  exports: [ROUTING_PROVIDER, OPTIMIZATION_PROVIDER]
})
export class RoutingModule {}
