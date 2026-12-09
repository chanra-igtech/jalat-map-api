import { Global, Module } from '@nestjs/common';

import { DatasetService } from './dataset.service';

/** The active dataset's manifest (/map-data/<region>/active), for every module. */
@Global()
@Module({
  providers: [DatasetService],
  exports: [DatasetService]
})
export class DatasetModule {}
