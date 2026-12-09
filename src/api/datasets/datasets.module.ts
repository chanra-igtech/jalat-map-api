import { Module } from '@nestjs/common';

import { DatasetsController } from './datasets.controller';
import { DatasetsService } from './datasets.service';

/** Admin: /admin/v1/datasets and /admin/v1/pipeline/history. */
@Module({
  controllers: [DatasetsController],
  providers: [DatasetsService]
})
export class DatasetsModule {}
