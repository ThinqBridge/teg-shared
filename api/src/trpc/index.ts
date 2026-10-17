import type { CreateExpressContextOptions } from '@trpc/server/adapters/express'

import { initTRPC, TRPCError } from '@trpc/server'
import { fromNodeHeaders } from 'better-auth/node'

import { auth, authDatabase } from '../controllers/auth/auth.route'
import { requireAdministrator } from '../utils/authorization'

export const createContext = async ({ req, res }: CreateExpressContextOptions) => {
  const session = await auth.api.getSession({ headers: fromNodeHeaders(req.headers) })
  return { database: authDatabase, req, res, session }
}

const trpc = initTRPC.context<typeof createContext>().create()

export const router = trpc.router
export const publicProcedure = trpc.procedure
export const protectedProcedure = publicProcedure.use(async ({ ctx, next }) => {
  if (!ctx.session) {
    throw new TRPCError({ code: 'UNAUTHORIZED', message: 'Please sign in to continue.' })
  }
  const account = await ctx.database.query<{ locked: boolean; role: string }>(
    'SELECT locked, role FROM users WHERE id = $1',
    [ctx.session.user.id]
  )
  if (!account.rows[0] || account.rows[0].locked)
    throw new TRPCError({ code: 'FORBIDDEN', message: 'This account is locked or unavailable.' })

  return next({
    ctx: { ...ctx, session: { ...ctx.session, user: { ...ctx.session.user, role: account.rows[0].role } } }
  })
})

export const adminProcedure = protectedProcedure.use(async ({ ctx, next }) => {
  await requireAdministrator(ctx.database, ctx.session.user.id)
  return next({ ctx })
})
