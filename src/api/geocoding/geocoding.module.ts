import { Module } from '@nestjs/common';

import { CONFIG, GatewayEnv } from '../../common/config';
import { Upstream } from '../../common/upstream';
import { RepositoriesModule } from '../../repositories/repositories.module';
import { GeocodingController } from './geocoding.controller';
import { GeocodingService } from './geocoding.service';
import { GEOCODING_PROVIDER } from './providers/geocoding.provider';
import { NominatimAdapter } from './providers/nominatim.adapter';

/**
 * /geocoding/search, /reverse, /autocomplete. The engine sits behind GEOCODING_PROVIDER: to replace
 * Nominatim, write another adapter and provide it here. Exported for health probes and metrics.
 */
@Module({
  imports: [RepositoriesModule],
  controllers: [GeocodingController],
  providers: [
    GeocodingService,
    {
      provide: GEOCODING_PROVIDER,
      inject: [CONFIG],
      useFactory: (config: GatewayEnv) =>
        new NominatimAdapter(new Upstream('nominatim', config.NOMINATIM_URL, { timeoutMs: config.UPSTREAM_TIMEOUT_MS }))
    }
  ],
  exports: [GEOCODING_PROVIDER]
})
export class GeocodingModule {}
