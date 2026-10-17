import { z } from 'zod'

export const authEmailSchema = z.email()

export const userNameSchema = z.string().trim().min(1).max(80)

export const userRoleSchema = z.enum(['SUPERUSER', 'USER'])

export const passkeyAuthenticateOptionsSchema = z.object({ challenge: z.string() }).passthrough()
