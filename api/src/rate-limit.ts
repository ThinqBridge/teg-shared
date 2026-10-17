import { createAuthRateLimiter } from './controllers/auth/auth.rate-limit'
import { env } from './env'
import { createRedisClient } from './utils/redis'

export const rateLimitRedis = createRedisClient(env.REDIS_URL)
rateLimitRedis.on('error', () => console.error('Rate limit Redis connection failed.'))

export const authRateLimiter = createAuthRateLimiter(rateLimitRedis)
