import { createExpressMiddleware } from '@trpc/server/adapters/express'
import { toNodeHandler } from 'better-auth/node'
import compression from 'compression'
import cookieParser from 'cookie-parser'
import cors from 'cors'
import express from 'express'
import { rateLimit } from 'express-rate-limit'
import helmet from 'helmet'

import { auth } from './controllers/auth/auth.route'
import { env } from './env'
import { rateLimitRedis } from './rate-limit'
import { createContext } from './trpc'
import { appRouter } from './trpc/router'
import { createRedisRateLimitStore } from './utils/redis'

const app = express()

const port = env.PORT
const redis = rateLimitRedis
const unmeteredAuthReads = new Set(['/api/auth/get-session', '/api/auth/passkey/generate-authenticate-options'])

if (env.TRUSTED_PROXIES?.length) app.set('trust proxy', env.TRUSTED_PROXIES)
else if (process.env.VERCEL === '1') app.set('trust proxy', 1)
await redis.connect()

app.use(helmet())
app.use(
  cors({
    credentials: true,
    origin: env.ALLOWED_ORIGINS.map((url) => url.origin)
  })
)
app.use(
  rateLimit({
    legacyHeaders: false,
    limit: 100,
    skip: (req) => env.NODE_ENV === 'development' || (req.method === 'GET' && unmeteredAuthReads.has(req.path)),
    standardHeaders: true,
    store: createRedisRateLimitStore(redis, 'thinqBridge:api:'),
    validate: { forwardedHeader: process.env.VERCEL !== '1' },
    windowMs: 15 * 60 * 1000
  })
)
app.use(compression())
app.all(
  '/api/auth/*splat',
  (req, _res, next) => {
    req.headers['x-auth-client-ip'] = req.ip ?? req.socket.remoteAddress ?? ''
    next()
  },
  toNodeHandler(auth)
)
app.use(express.json())
app.use(cookieParser(env.COOKIE_SECRET))

app.use(['/trpc', '/api/trpc'], createExpressMiddleware({ createContext, router: appRouter }))

app.get(['/health', '/api/health'], (_req, res) => {
  res.json({
    status: 'ok'
  })
})

if (!process.env.VERCEL) {
  app.listen(port, () => {
    console.log(`API running on http://localhost:${port}`)
  })
}

export default app
