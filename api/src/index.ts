import compression from 'compression'
import cookieParser from 'cookie-parser'
import cors from 'cors'
import express from 'express'
import { rateLimit } from 'express-rate-limit'
import helmet from 'helmet'

import { env } from './env'

const app = express()

const port = env.PORT

app.use(helmet())
app.use(
  cors({
    origin: env.ALLOWED_ORIGINS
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

app.get('/health', (_req, res) => {
  res.json({
    status: 'ok'
  })
})

app.listen(port, () => {
  console.log(`API running on http://localhost:${port}`)
})
