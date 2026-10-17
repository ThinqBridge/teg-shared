import { protectedProcedure, publicProcedure, router } from '.'
import { articleRouter } from '../controllers/article/article.route'
import { feedRouter } from '../controllers/feed/feed.route'
import { linkRouter } from '../controllers/link/link.route'
import { projectRouter } from '../controllers/project/project.route'
import { adminRouter } from './admin'

export const appRouter = router({
  admin: adminRouter,
  articles: articleRouter,
  dashboard: protectedProcedure.query(({ ctx }) => ({ user: ctx.session.user })),
  feeds: feedRouter,
  health: publicProcedure.query(() => ({ status: 'ok' as const })),
  links: linkRouter,
  projects: projectRouter
})

export type AppRouter = typeof appRouter
