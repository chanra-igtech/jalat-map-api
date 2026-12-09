import { IsString, MinLength } from 'class-validator';

/** Redis settings, validated when the client is created. */
export class IORedisConfig {
  /** e.g. redis://redis:6379 */
  @IsString()
  @MinLength(8)
  REDIS_URL: string;
}
