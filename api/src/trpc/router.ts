import { protectedProcedure, publicProcedure, router } from '.'

export const appRouter = router({
  dashboard: protectedProcedure.query(({ ctx }) => ({ user: ctx.session.user })),
  health: publicProcedure.query(() => ({ status: 'ok' as const }))
})

export type AppRouter = typeof appRouter
