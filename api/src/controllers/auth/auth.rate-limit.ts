import type { Options } from 'express-rate-limit'
import type { RedisStore } from 'rate-limit-redis'
import type { RedisClientType } from 'redis'

import { createRedisRateLimitStore } from '../../utils/redis'

export interface AuthRateLimiter {
  consume: (
    key: string,
    rule: { max: number; window: number }
  ) => Promise<{
    allowed: boolean
    retryAfter: null | number
  }>
}

export function createAuthRateLimiter(redis: RedisClientType, prefix = 'thinqBridge:auth:'): AuthRateLimiter {
  const stores = new Map<number, Promise<RedisStore>>()

  return {
    async consume(key, rule) {
      let initialized = stores.get(rule.window)
      if (!initialized) {
        const store = createRedisRateLimitStore(redis, prefix)
        initialized = store
          .init({ windowMs: rule.window * 1000 } as Options)
          .then(() => store)
          .catch((error: unknown) => {
            stores.delete(rule.window)
            throw error
          })
        stores.set(rule.window, initialized)
      }

      const { resetTime, totalHits } = await (await initialized).increment(key)
      return {
        allowed: totalHits <= rule.max,
        retryAfter: resetTime ? Math.max(1, Math.ceil((resetTime.getTime() - Date.now()) / 1000)) : rule.window
      }
    }
  }
}
