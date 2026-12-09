import { Global, Module, OnApplicationShutdown } from '@nestjs/common';
import Redis from 'ioredis';

import { InjectIORedis } from './ioredis.decorator';
import { IORedisProvider } from './ioredis.provider';
import { RedisCacheService } from './redis-cache.service';

/** The Redis client (API-key cache, rate counters) and the response cache, for every module. */
@Global()
@Module({
  providers: [IORedisProvider, RedisCacheService],
  exports: [IORedisProvider, RedisCacheService]
})
export class IORedisModule implements OnApplicationShutdown {
  constructor(@InjectIORedis() private readonly redis: Redis) {}

  async onApplicationShutdown() {
    await this.redis.quit().catch(() => undefined);
  }
}
