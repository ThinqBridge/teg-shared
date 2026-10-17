import { protectedProcedure, publicProcedure, router } from '.'
import { feedRouter } from '../controllers/feed/feed.route'
import { projectRouter } from '../controllers/project/project.route'
import { adminRouter } from './admin'

export const appRouter = router({
  admin: adminRouter,
  dashboard: protectedProcedure.query(({ ctx }) => ({ user: ctx.session.user })),
  feeds: feedRouter,
  health: publicProcedure.query(() => ({ status: 'ok' as const })),
  projects: projectRouter
})

export type AppRouter = typeof appRouter
