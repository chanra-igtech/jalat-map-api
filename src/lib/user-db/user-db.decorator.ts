import { Inject } from '@nestjs/common';

import { USER_DB_TOKEN } from './user-db.constant';

/** The User Service database pool (read-only), or null when USER_DB_URL is not configured. */
export const InjectUserDb = () => Inject(USER_DB_TOKEN);
