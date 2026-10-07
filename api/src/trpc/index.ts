import type { CreateExpressContextOptions } from '@trpc/server/adapters/express'

import { initTRPC, TRPCError } from '@trpc/server'
import { fromNodeHeaders } from 'better-auth/node'

import { auth } from '../auth'

export const createContext = async ({ req, res }: CreateExpressContextOptions) => {
  const session = await auth.api.getSession({ headers: fromNodeHeaders(req.headers) })
  return { req, res, session }
}

const trpc = initTRPC.context<typeof createContext>().create()

export const router = trpc.router
export const publicProcedure = trpc.procedure
export const protectedProcedure = publicProcedure.use(({ ctx, next }) => {
  if (!ctx.session) {
    throw new TRPCError({ code: 'UNAUTHORIZED', message: 'Please sign in to continue.' })
  }

  return next({ ctx: { ...ctx, session: ctx.session } })
})
