import type { auth } from '@api/auth'

import { passkeyClient } from '@better-auth/passkey/client'
import { emailOTPClient, inferAdditionalFields } from 'better-auth/client/plugins'
import { createAuthClient } from 'better-auth/react'

import { env } from './env'

export const authClient = createAuthClient({
  baseURL: env.VITE_API_URL,
  fetchOptions: { credentials: 'include' },
  plugins: [emailOTPClient(), passkeyClient(), inferAdditionalFields<typeof auth>()]
})

export type AuthUser = typeof authClient.$Infer.Session.user

export function authErrorMessage(error: unknown) {
  return error instanceof Error ? error.message : 'Something went wrong. Please try again.'
}
