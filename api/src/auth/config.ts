import type { Pool } from 'pg'

import { passkey } from '@better-auth/passkey'
import { betterAuth } from 'better-auth'
import { emailOTP } from 'better-auth/plugins'
import { z } from 'zod'

interface AuthOptions {
  appURL: string
  baseURL: string
  database: Pool
  rateLimitEnabled?: boolean
  secret: string
  sendCode: (email: string, code: string) => Promise<void>
}

export function createAuth(options: AuthOptions) {
  const appURL = new URL(options.appURL)

  return betterAuth({
    account: { modelName: 'Account' },
    advanced: { ipAddress: { ipAddressHeaders: ['x-auth-client-ip'] } },
    appName: 'ThinqBridge',
    baseURL: options.baseURL,
    database: options.database,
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
        authenticatorSelection: {
          residentKey: 'required',
          userVerification: 'required'
        },
        origin: appURL.origin,
        rpID: appURL.hostname,
        rpName: 'ThinqBridge',
        schema: { passkey: { modelName: 'Passkey' } }
      })
    ],
    rateLimit: {
      customRules: {
        '/email-otp/send-verification-otp': { max: 3, window: 60 },
        '/sign-in/email-otp': { max: 5, window: 60 }
      },
      enabled: options.rateLimitEnabled ?? true
    },
    secret: options.secret,
    session: {
      expiresIn: 60 * 60 * 24 * 7,
      freshAge: 60 * 60,
      modelName: 'Session',
      updateAge: 60 * 60 * 24
    },
    trustedOrigins: [appURL.origin],
    user: {
      additionalFields: {
        firstName: {
          required: true,
          type: 'string',
          validator: { input: z.string().trim().min(1).max(80) }
        },
        lastName: {
          required: true,
          type: 'string',
          validator: { input: z.string().trim().min(1).max(80) }
        }
      },
      modelName: 'User'
    },
    verification: { modelName: 'Verification' }
  })
}
