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
    COOKIE_SECRET: z.string().min(1),
    DATABASE_URL: z.string().min(1),
    PORT: z.coerce.number().int().positive()
  }
})
