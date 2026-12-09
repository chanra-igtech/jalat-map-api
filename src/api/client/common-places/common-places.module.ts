import { Module } from '@nestjs/common';

import { CommonPlacesController } from './common-places.controller';
import { CommonPlacesService } from './common-places.service';

/** /api/v1/common-places/tiles/{z}/{x}/{y}: Jalat's common places as vector tiles. */
@Module({
  controllers: [CommonPlacesController],
  providers: [CommonPlacesService]
})
export class CommonPlacesModule {}
