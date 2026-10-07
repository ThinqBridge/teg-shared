import { createExpressMiddleware } from '@trpc/server/adapters/express'
import compression from 'compression'
import cookieParser from 'cookie-parser'
import cors from 'cors'
import express from 'express'
import { rateLimit } from 'express-rate-limit'
import helmet from 'helmet'

import { env } from './env'
import { createContext } from './trpc'
import { appRouter } from './trpc/router'

const app = express()

const port = env.PORT

app.use(helmet())
app.use(
  cors({
    origin: env.ALLOWED_ORIGINS.map((url) => url.origin)
  })
)
app.use(
  rateLimit({
    legacyHeaders: false,
    limit: 100,
    standardHeaders: true,
    windowMs: 15 * 60 * 1000
  })
)
app.use(compression())
app.use(express.json())
app.use(cookieParser(env.COOKIE_SECRET))

app.use('/trpc', createExpressMiddleware({ createContext, router: appRouter }))

app.get('/health', (_req, res) => {
  res.json({
    status: 'ok'
  })
})

app.listen(port, () => {
  console.log(`API running on http://localhost:${port}`)
})
