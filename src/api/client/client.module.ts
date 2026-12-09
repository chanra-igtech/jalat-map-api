import { Module } from '@nestjs/common';

import { CommonPlacesModule } from './common-places/common-places.module';
import { GeocodingModule } from './geocoding/geocoding.module';
import { MapModule } from './map/map.module';
import { RoutingModule } from './routing/routing.module';

/**
 * The client API (map-api-gateway, public): /api/v1/map, /geocoding, /routing, and the common
 * places' vector tiles. Every route needs an API key with the matching scope, except the tiles.
 */
@Module({
  imports: [
    // -- in this order in Swagger
    MapModule,
    GeocodingModule,
    RoutingModule,
    CommonPlacesModule
  ]
})
export class ClientApiModule {}
