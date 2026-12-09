import { Module } from '@nestjs/common';

import { GeocodingModule } from './geocoding/geocoding.module';
import { MapModule } from './map/map.module';
import { RoutingModule } from './routing/routing.module';

/** The public API's features (map-api-gateway): /api/v1/map, /geocoding, /routing. */
@Module({
  imports: [
    // -- in this order in Swagger
    MapModule,
    GeocodingModule,
    RoutingModule
  ]
})
export class ApiModule {}
