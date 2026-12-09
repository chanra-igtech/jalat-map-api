import { Logger } from '@nestjs/common';
import Redis from 'ioredis';

import { ConfigService } from '@lib/config';
import { IOREDIS_TOKEN } from './ioredis.constant';
import { IORedisConfig } from './ioredis.dto';

export const IORedisProvider = {
  inject: [ConfigService],
  provide: IOREDIS_TOKEN,
  useFactory: (configService: ConfigService) => {
    const config = configService.validate('IORedisModule', IORedisConfig);
    const redis = new Redis(config.REDIS_URL, {
      maxRetriesPerRequest: 1,
      enableOfflineQueue: false,
      connectTimeout: 2_000,
      lazyConnect: false
    });
    // Log each distinct connection problem once, not on every reconnect attempt.
    let last = '';
    redis.on('error', (e: Error) => {
      if (e.message !== last) new Logger('Redis').warn(e.message);
      last = e.message;
    });
    redis.on('ready', () => (last = ''));
    return redis;
  }
};
