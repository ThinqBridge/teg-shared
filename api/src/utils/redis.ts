import type { RedisClientType } from 'redis'

import { RedisStore } from 'rate-limit-redis'
import { createClient } from 'redis'

export function createRedisClient(url: string) {
  return createClient({ disableOfflineQueue: true, url })
}

export function createRedisRateLimitStore(redis: RedisClientType, prefix: string) {
  return new RedisStore({
    prefix,
    sendCommand: (...args: string[]) => redis.sendCommand(args)
  })
}
