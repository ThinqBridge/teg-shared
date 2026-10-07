import { createEnv } from '@t3-oss/env-core'
import { z } from 'zod'

export const env = createEnv({
  runtimeEnv: process.env,
  server: {
    ALLOWED_ORIGINS: z.array(z.url()),
    COOKIE_SECRET: z.string().min(1),
    PORT: z.coerce.number().int().positive()
  }
})
