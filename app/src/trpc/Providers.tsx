import type { AppRouter } from '@api/trpc/router'
import type { ReactNode } from 'react'

import { QueryCache, QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createTRPCClient, httpBatchLink } from '@trpc/client'
import { useState } from 'react'

import { env } from '../env'
import { notificationFeedback } from '../utils/notifications'
import { TRPCProvider as TRPCProviderAlias } from './'

export function TRPCProvider({ children }: { children: ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        queryCache: new QueryCache({ onError: (error) => notificationFeedback.setError(error.message) })
      })
  )
  const [trpcClient] = useState(() =>
    createTRPCClient<AppRouter>({
      links: [
        httpBatchLink({
          fetch(url, options) {
            return fetch(url, { ...options, credentials: 'include' })
          },
          url: `${env.VITE_API_URL.replace(/\/$/, '')}/api/trpc`
        })
      ]
    })
  )

  return (
    <QueryClientProvider client={queryClient}>
      <TRPCProviderAlias queryClient={queryClient} trpcClient={trpcClient}>
        {children}
      </TRPCProviderAlias>
    </QueryClientProvider>
  )
}
