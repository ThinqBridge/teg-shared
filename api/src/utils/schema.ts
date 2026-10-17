import type { Temporal } from 'temporal-polyfill'

import { z } from 'zod'

// Checked by tag because the ORM may decode with the polyfill or native Temporal.
export const timestampSchema = z
  .custom<Temporal.Instant>((value) => Object.prototype.toString.call(value) === '[object Temporal.Instant]')
  .transform((value) => value.toString())

export const auditUserSchema = z.object({ email: z.string(), id: z.string(), name: z.string() }).nullable()
