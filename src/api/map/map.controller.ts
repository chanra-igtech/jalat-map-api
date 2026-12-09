import { Controller, Get, Query } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiSecurity, ApiTags } from '@nestjs/swagger';

import { RequireScope } from '../../auth/api-key.guard';
import { ApiErrors, envelopeExample } from '../../common/swagger';
import { EXAMPLES } from '../../examples';
import { StylesQueryDto } from './map.dto';
import { MapService } from './map.service';

@ApiTags('map')
@ApiSecurity('api-key')
@RequireScope('map')
@Controller({ path: 'map', version: '1' })
export class MapController {
  constructor(private readonly map: MapService) {}

  @Get('styles')
  @ApiOperation({ summary: 'MapLibre styles (OSM Bright, Positron) in Khmer, English or both' })
  @ApiOkResponse({ description: 'Style list', schema: { example: envelopeExample(EXAMPLES.styles, { cached: undefined }) } })
  @ApiErrors(401, 403, 422, 429, 502)
  styles(@Query() q: StylesQueryDto) {
    return this.map.listStyles(q.language);
  }

  @Get('metadata')
  @ApiOperation({
    summary: 'The active dataset: version, OSM date, bounds, tile URLs, routing profiles',
    description: 'The version changes on every publish or rollback; cached answers are keyed by it.'
  })
  @ApiOkResponse({ description: 'Metadata', schema: { example: envelopeExample(EXAMPLES.metadata, { cached: undefined }) } })
  @ApiErrors(401, 403, 429, 503)
  metadata() {
    return this.map.metadata();
  }
}
