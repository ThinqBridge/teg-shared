import { APIError } from 'better-auth/api'
import { Pool } from 'pg'
import { Resend } from 'resend'

import { env } from '../../env'
import { authRateLimiter } from '../../rate-limit'
import { createAuth } from './auth.config'

export const authDatabase = new Pool({ connectionString: env.DATABASE_URL })

export const auth = createAuth({
  appURL: env.APP_URL,
  baseURL: env.AUTH_URL,
  database: authDatabase,
  production: env.NODE_ENV === 'production',
  rateLimiter: authRateLimiter,
  secret: env.AUTH_SECRET,
  async sendCode(email, code) {
    if (!env.RESEND_API_KEY || !env.EMAIL_FROM) {
      throw new APIError('SERVICE_UNAVAILABLE', {
        message: 'Email delivery is not configured. Please try again later.'
      })
    }

    const resend = new Resend(env.RESEND_API_KEY)
    const { error } = await resend.emails.send({
      from: env.EMAIL_FROM,
      subject: 'Your ThinqBridge sign-in code',
      text: `Your sign-in code is ${code}. It expires in 5 minutes. If you did not request this code, you can ignore this email.`,
      to: email
    })

    if (error) {
      throw new APIError('SERVICE_UNAVAILABLE', {
        message: 'We could not send your code. Please try again later.'
      })
    }
  }
})
