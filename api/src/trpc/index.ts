import type { CreateExpressContextOptions } from '@trpc/server/adapters/express'

import { initTRPC } from '@trpc/server'

export const createContext = ({ req, res }: CreateExpressContextOptions) => ({
  req,
  res
})

const trpc = initTRPC.context<typeof createContext>().create()

export const router = trpc.router
export const publicProcedure = trpc.procedure
