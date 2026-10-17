import type { Pool } from 'pg'

import { passkey } from '@better-auth/passkey'
import { betterAuth } from 'better-auth'
import { APIError, createAuthMiddleware, getSessionFromCtx } from 'better-auth/api'
import { emailOTP } from 'better-auth/plugins'
import { createHmac } from 'node:crypto'

import type { AuthRateLimiter } from './auth.rate-limit'

import { authEmailSchema, passkeyAuthenticateOptionsSchema, userNameSchema, userRoleSchema } from './auth.schema'
import { validateAuthTransport } from './auth.security'

interface AuthOptions {
  appURL: string
  baseURL: string
  database: Pool
  production?: boolean
  rateLimitEnabled?: boolean
  rateLimiter: AuthRateLimiter
  secret: string
  sendCode: (email: string, code: string) => Promise<void>
}

export function createAuth(options: AuthOptions) {
  const appURL = new URL(options.appURL)
  const production = options.production ?? false
  validateAuthTransport({ ...options, production })
  const rateLimiter = options.rateLimiter

  return betterAuth({
    account: { modelName: 'accounts' },
    advanced: {
      ipAddress: { ipAddressHeaders: ['x-auth-client-ip'] },
      ...(production ? { useSecureCookies: true } : {})
    },
    appName: 'ThinqBridge',
    baseURL: options.baseURL,
    database: options.database,
    databaseHooks: {
      session: {
        create: {
          async before(session) {
            const result = await options.database.query<{ locked: boolean }>('SELECT locked FROM users WHERE id = $1', [
              session.userId
            ])
            if (result.rows[0]?.locked)
              throw new APIError('FORBIDDEN', { code: 'ACCOUNT_LOCKED', message: 'This account is locked.' })
          }
        }
      }
    },
    hooks: {
      after: createAuthMiddleware(async (ctx) => {
        if (ctx.path !== '/passkey/generate-authenticate-options') return
        const response = passkeyAuthenticateOptionsSchema.safeParse(ctx.context.returned)
        if (response.success) return ctx.json({ ...response.data, userVerification: 'required' })
      }),
      before: createAuthMiddleware(async (ctx) => {
        if (ctx.path === '/sign-in/email-otp' || ctx.path === '/email-otp/send-verification-otp') {
          const email = authEmailSchema.safeParse(ctx.body?.email)
          if (email.success) {
            const result = await options.database.query<{ locked: boolean }>(
              'SELECT locked FROM users WHERE lower(email) = $1',
              [email.data.trim().toLowerCase()]
            )
            if (result.rows[0]?.locked)
              throw new APIError('FORBIDDEN', { code: 'ACCOUNT_LOCKED', message: 'This account is locked.' })
          }
        }
        if (
          options.rateLimitEnabled !== false &&
          (ctx.path === '/email-otp/send-verification-otp' || ctx.path === '/sign-in/email-otp')
        ) {
          const email = authEmailSchema.safeParse(ctx.body?.email)
          if (email.success) {
            const identifier = createHmac('sha256', options.secret)
              .update(email.data.trim().toLowerCase())
              .digest('hex')
            const limit = await rateLimiter.consume(`email:${ctx.path}:${identifier}`, {
              max: ctx.path === '/sign-in/email-otp' ? 5 : 3,
              window: 60
            })
            if (!limit.allowed) {
              throw new APIError(
                'TOO_MANY_REQUESTS',
                { message: 'Too many requests. Please try again later.' },
                { 'Retry-After': String(limit.retryAfter ?? 60) }
              )
            }
          }
        }
        if (ctx.path !== '/passkey/delete-passkey') return
        const session = await getSessionFromCtx(ctx)
        if (!session) throw new APIError('UNAUTHORIZED', { message: 'Please sign in to continue.' })
        if (Date.now() - new Date(session.session.createdAt).getTime() >= 60 * 60 * 1000) {
          throw new APIError('FORBIDDEN', {
            code: 'SESSION_NOT_FRESH',
            message: 'Sign in again before removing a passkey.'
          })
        }
      })
    },
    plugins: [
      emailOTP({
        allowedAttempts: 3,
        expiresIn: 300,
        otpLength: 6,
        async sendVerificationOTP({ email, otp }) {
          await options.sendCode(email, otp)
        },
        storeOTP: 'hashed'
      }),
      passkey({
        authentication: {
          afterVerification({ verification }) {
            if (!verification.authenticationInfo.userVerified) {
              throw new APIError('UNAUTHORIZED', { message: 'Passkey user verification is required.' })
            }
          }
        },
        authenticatorSelection: {
          residentKey: 'required',
          userVerification: 'required'
        },
        origin: appURL.origin,
        registration: {
          afterVerification({ verification }) {
            if (!verification.registrationInfo?.userVerified) {
              throw new APIError('UNAUTHORIZED', { message: 'Passkey user verification is required.' })
            }
          }
        },
        rpID: appURL.hostname,
        rpName: 'ThinqBridge',
        schema: { passkey: { modelName: 'passkeys' } }
      })
    ],
    rateLimit: {
      customRules: {
        '/email-otp/send-verification-otp': { max: 3, window: 60 },
        '/sign-in/email-otp': { max: 5, window: 60 }
      },
      customStorage: rateLimiter,
      enabled: options.rateLimitEnabled ?? true
    },
    secret: options.secret,
    session: {
      expiresIn: 60 * 60 * 24 * 7,
      freshAge: 60 * 60,
      modelName: 'sessions',
      updateAge: 60 * 60 * 24
    },
    trustedOrigins: [appURL.origin],
    user: {
      additionalFields: {
        firstName: {
          required: true,
          type: 'string',
          validator: { input: userNameSchema }
        },
        lastName: {
          required: true,
          type: 'string',
          validator: { input: userNameSchema }
        },
        locked: { defaultValue: false, input: false, required: false, type: 'boolean' },
        role: {
          defaultValue: 'USER',
          input: false,
          required: false,
          type: 'string',
          validator: { input: userRoleSchema }
        }
      },
      modelName: 'users'
    },
    verification: { modelName: 'verifications' }
  })
}
