import { RedisOptions } from 'ioredis';
import { env } from './env.config';

export const redisConnectionConfig: RedisOptions = {
  host: env.REDIS_HOST,
  port: env.REDIS_PORT,
  password: env.REDIS_PASSWORD || undefined,
  maxRetriesPerRequest: null, // Required by BullMQ
  enableReadyCheck: false,
  lazyConnect: true,
  retryStrategy(times) {
    // Retry connection up to 3 times with exponential backoff
    if (times > 3) {
      return null; // Stop retrying if Redis is unavailable (e.g. in test runs without Docker)
    }
    return Math.min(times * 100, 2000);
  }
};
