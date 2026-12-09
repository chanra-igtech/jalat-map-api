import { Module } from '@nestjs/common';

import { ApiKeysController } from './api-keys.controller';
import { ApiKeysService } from './api-keys.service';

/** Admin: /admin/v1/api-keys. */
@Module({
  controllers: [ApiKeysController],
  providers: [ApiKeysService]
})
export class ApiKeysModule {}
