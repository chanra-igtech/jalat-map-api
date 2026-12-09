import { Module } from '@nestjs/common';

import { AdminCommonPlacesController } from './common-places.controller';
import { AdminCommonPlacesService } from './common-places.service';

/** Admin: /admin/v1/common-places (sync from the User Service, status). */
@Module({
  controllers: [AdminCommonPlacesController],
  providers: [AdminCommonPlacesService]
})
export class AdminCommonPlacesModule {}
