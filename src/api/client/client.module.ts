import { Module } from '@nestjs/common';

import { GeocodingModule } from './geocoding/geocoding.module';
import { MapModule } from './map/map.module';
import { RoutingModule } from './routing/routing.module';

/**
 * The client API (map-api-gateway, public): /api/v1/map, /geocoding, /routing. Every route needs
 * an API key with the matching scope.
 */
@Module({
  imports: [
    // -- in this order in Swagger
    MapModule,
    GeocodingModule,
    RoutingModule
  ]
})
export class ClientApiModule {}
