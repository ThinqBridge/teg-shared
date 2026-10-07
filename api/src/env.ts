import { createEnv } from '@t3-oss/env-core'
import { z } from 'zod'

export const env = createEnv({
  runtimeEnv: process.env,
  server: {
    // ALLOWED_ORIGINS convert comma-separated string to array of URLs
    ALLOWED_ORIGINS: z.string().transform((val) =>
      val
        .split(',')
        .map((url) => url.trim())
        .map((url) => new URL(url))
    ),
    APP_URL: z.url(),
    AUTH_SECRET: z.string().min(32),
    AUTH_URL: z.url(),
    COOKIE_SECRET: z.string().min(1),
    DATABASE_URL: z.string().min(1),
    EMAIL_FROM: z.string().min(1).optional(),
    PORT: z.coerce.number().int().positive(),
    RESEND_API_KEY: z.string().min(1).optional()
  }
})
