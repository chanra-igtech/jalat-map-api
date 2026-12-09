import { Controller, Get, HttpCode, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';

import { SyncQueryDto } from './common-places.dto';
import { AdminCommonPlacesService } from './common-places.service';

@ApiTags('common-places')
@ApiBearerAuth()
@Controller({ path: 'common-places', version: '1' })
export class AdminCommonPlacesController {
  constructor(private readonly commonPlaces: AdminCommonPlacesService) {}

  @Get()
  @ApiOperation({ summary: 'Sync status: whether it is on, places stored, content version and the latest runs' })
  status() {
    return this.commonPlaces.status();
  }

  @Post('sync')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Copy the common places from the User Service now (otherwise every COMMON_PLACES_SYNC_INTERVAL_S). Returns the run.'
  })
  sync(@Query() query: SyncQueryDto) {
    return this.commonPlaces.sync('manual', query.force);
  }
}
