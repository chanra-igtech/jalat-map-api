import { Global, Module, OnApplicationShutdown } from '@nestjs/common';
import { Pool } from 'pg';

import { InjectUserDb } from './user-db.decorator';
import { UserDbProvider } from './user-db.provider';

/** Read-only access to the Jalat User Service database (common places). Admin service only. */
@Global()
@Module({
  providers: [UserDbProvider],
  exports: [UserDbProvider]
})
export class UserDbModule implements OnApplicationShutdown {
  constructor(@InjectUserDb() private readonly pool: Pool | null) {}

  async onApplicationShutdown() {
    await this.pool?.end().catch(() => undefined);
  }
}
