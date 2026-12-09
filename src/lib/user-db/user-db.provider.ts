import { Logger } from '@nestjs/common';
import { Pool } from 'pg';

import { ConfigService } from '@lib/config';
import { USER_DB_TOKEN } from './user-db.constant';
import { USER_DB_DISABLED, UserDbConfig } from './user-db.dto';

const logger = new Logger('UserDbModule');

/**
 * A small pg pool on the User Service database. Every session is read-only
 * (default_transaction_read_only), so a misconfigured login can still never write there.
 * Lazy: nothing connects until the first query.
 */
export const UserDbProvider = {
  inject: [ConfigService],
  provide: USER_DB_TOKEN,
  useFactory: (configService: ConfigService): Pool | null => {
    const config = configService.validate('UserDbModule', UserDbConfig);
    const url = config.USER_DB_URL?.trim() ?? '';
    if (USER_DB_DISABLED.includes(url.toLowerCase())) {
      logger.log('USER_DB_URL is not set: the common places sync is off');
      return null;
    }
    const pool = new Pool({
      connectionString: url,
      max: 2,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 5_000,
      statement_timeout: config.USER_DB_STATEMENT_TIMEOUT_MS,
      application_name: 'jalat-map-admin',
      options: '-c default_transaction_read_only=on'
    });
    pool.on('error', e => logger.warn(`idle connection error: ${e.message}`));
    return pool;
  }
};
