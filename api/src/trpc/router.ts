import { protectedProcedure, publicProcedure, router } from '.'
import { adminRouter } from './admin'
import { projectsRouter } from './projects'

export const appRouter = router({
  admin: adminRouter,
  dashboard: protectedProcedure.query(({ ctx }) => ({ user: ctx.session.user })),
  health: publicProcedure.query(() => ({ status: 'ok' as const })),
  projects: projectsRouter
})

export type AppRouter = typeof appRouter
