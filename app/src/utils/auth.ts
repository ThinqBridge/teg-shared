import type { QueryClient } from '@tanstack/react-query'
import type { NavigateFunction } from 'react-router'

import { authClient } from '../auth'

export function isPasskeySupported() {
  return typeof window !== 'undefined' && typeof window.PublicKeyCredential !== 'undefined'
}

export function sendLoginCode(email: string) {
  return authClient.emailOtp.sendVerificationOtp({ email, type: 'sign-in' })
}

export async function signOutAndRedirect(
  queryClient: QueryClient,
  navigate: NavigateFunction,
  fallbackMessage: string
) {
  const result = await authClient.signOut()
  if (result.error) throw new Error(result.error.message ?? fallbackMessage)
  queryClient.clear()
  await navigate('/login', { replace: true })
}
