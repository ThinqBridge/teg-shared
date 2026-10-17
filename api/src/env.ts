import { createEnv } from '@t3-oss/env-core'
import { z } from 'zod'

import { validateAuthTransport } from './controllers/auth/auth.security'
import { parseCommaSeparated } from './utils/strings'

export const env = createEnv({
  runtimeEnv: process.env,
  server: {
    // ALLOWED_ORIGINS convert comma-separated string to array of URLs
    ALLOWED_ORIGINS: z.string().transform((value) => parseCommaSeparated(value).map((url) => new URL(url))),
    APP_URL: z.url(),
    AUTH_SECRET: z.string().min(32),
    AUTH_URL: z.url(),
    COOKIE_SECRET: z.string().min(1),
    DATABASE_URL: z.string().min(1),
    EMAIL_FROM: z.string().min(1).optional(),
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().positive(),
    REDIS_URL: z.url().refine((url) => ['redis:', 'rediss:'].includes(new URL(url).protocol)),
    RESEND_API_KEY: z.string().min(1).optional(),
    SERVICE_URL: z.url().default('http://localhost:8000'),
    TEMPORAL_ADDRESS: z.string().min(1).default('localhost:7233'),
    TEMPORAL_NAMESPACE: z.string().min(1).default('default'),
    TEMPORAL_TASK_QUEUE: z.string().min(1).default('feed-ingestion'),
    TRUSTED_PROXIES: z
      .string()
      .transform((value) => parseCommaSeparated(value).filter(Boolean))
      .optional()
  }
})

validateAuthTransport({
  allowedOrigins: env.ALLOWED_ORIGINS.map((url) => url.href),
  appURL: env.APP_URL,
  baseURL: env.AUTH_URL,
  production: env.NODE_ENV === 'production'
})
