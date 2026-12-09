import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';

import { HistoryQueryDto, RegionQueryDto } from './datasets.dto';
import { DatasetsService } from './datasets.service';

/** Read-only view of /map-data: versions, manifests, validation reports, pipeline history. */
@ApiTags('datasets')
@ApiBearerAuth()
@Controller({ version: '1' })
export class DatasetsController {
  constructor(private readonly datasets: DatasetsService) {}

  @Get('datasets')
  @ApiOperation({ summary: 'Published versions of a region, newest first, with the active one marked' })
  list(@Query() q: RegionQueryDto) {
    return this.datasets.list(q.region);
  }

  @Get('datasets/:version')
  @ApiOperation({ summary: 'Manifest and validation report of one version' })
  get(@Param('version') version: string, @Query() q: RegionQueryDto) {
    return this.datasets.get(version, q.region);
  }

  @Get('pipeline/history')
  @ApiOperation({ summary: 'Pipeline actions (publish, rollback, prune, admin-import…), newest first' })
  history(@Query() q: HistoryQueryDto) {
    return this.datasets.history(q.region, q.limit);
  }
}
