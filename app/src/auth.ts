import type { auth } from '@api/controllers/auth/auth.route'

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

export { authErrorMessage } from './utils/async'
