import { TRPCError } from '@trpc/server'
import { randomUUID } from 'node:crypto'
import { z } from 'zod'

import { protectedProcedure, router } from '.'

const project = z.object({
  active: z.boolean(),
  createdAt: z.date(),
  id: z.string(),
  name: z.string(),
  ownerId: z.string(),
  ownerName: z.string(),
  updatedAt: z.date()
})
const name = z.string().trim().min(1).max(120)
const identifier = z.object({ id: z.uuid() })

export const projectsRouter = router({
  create: protectedProcedure
    .input(z.object({ name, ownerId: z.string().min(1).max(128).optional() }))
    .mutation(async ({ ctx, input }) => {
      const ownerId = input.ownerId ?? ctx.session.user.id
      if (ownerId !== ctx.session.user.id && ctx.session.user.role !== 'SUPERUSER') {
        throw new TRPCError({ code: 'FORBIDDEN', message: 'Only administrators can assign another project owner.' })
      }
      const owner = await ctx.database.query('SELECT id FROM users WHERE id = $1', [ownerId])
      if (!owner.rowCount) throw new TRPCError({ code: 'BAD_REQUEST', message: 'Select an existing project owner.' })
      try {
        const result = await ctx.database.query<{ id: string }>(
          'INSERT INTO projects (id, name, "ownerId", created_by) VALUES ($1, $2, $3, $4) RETURNING id',
          [randomUUID(), input.name, ownerId, ctx.session.user.id]
        )
        return result.rows[0]!
      } catch (error) {
        throwProjectError(error)
      }
    }),
  delete: protectedProcedure.input(identifier).mutation(async ({ ctx, input }) => {
    const result = await ctx.database.query(
      'UPDATE projects SET deleted_at = now(), deleted_by = $2, "updatedAt" = now(), updated_by = $2 WHERE id = $1 AND deleted_at IS NULL AND ("ownerId" = $2 OR $3) RETURNING id',
      [input.id, ctx.session.user.id, ctx.session.user.role === 'SUPERUSER']
    )
    if (!result.rowCount) throw new TRPCError({ code: 'NOT_FOUND', message: 'Project not found.' })
    return { success: true }
  }),
  list: protectedProcedure.query(async ({ ctx }) => {
    const result = await ctx.database.query(
      'SELECT p.id, p.name, p.active, p."ownerId", p."createdAt", p."updatedAt", u.name AS "ownerName" FROM projects p JOIN users u ON u.id = p."ownerId" WHERE p.deleted_at IS NULL AND (p."ownerId" = $1 OR $2) ORDER BY p."createdAt" DESC, p.id',
      [ctx.session.user.id, ctx.session.user.role === 'SUPERUSER']
    )
    return z.array(project).parse(result.rows)
  }),
  update: protectedProcedure
    .input(identifier.extend({ active: z.boolean(), name, ownerId: z.string().min(1).max(128).optional() }))
    .mutation(async ({ ctx, input }) => {
      if (input.ownerId !== undefined) {
        if (ctx.session.user.role !== 'SUPERUSER')
          throw new TRPCError({ code: 'FORBIDDEN', message: 'Only administrators can change project ownership.' })
        const owner = await ctx.database.query('SELECT id FROM users WHERE id = $1', [input.ownerId])
        if (!owner.rowCount) throw new TRPCError({ code: 'BAD_REQUEST', message: 'Select an existing project owner.' })
      }
      try {
        const result = await ctx.database.query(
          'UPDATE projects SET name = $2, active = $3, "updatedAt" = now(), updated_by = $4, "ownerId" = COALESCE($6, "ownerId") WHERE id = $1 AND deleted_at IS NULL AND ("ownerId" = $4 OR $5) RETURNING id',
          [
            input.id,
            input.name,
            input.active,
            ctx.session.user.id,
            ctx.session.user.role === 'SUPERUSER',
            input.ownerId ?? null
          ]
        )
        if (!result.rowCount) throw new TRPCError({ code: 'NOT_FOUND', message: 'Project not found.' })
        return { success: true }
      } catch (error) {
        throwProjectError(error)
      }
    })
})

function throwProjectError(error: unknown): never {
  if (error && typeof error === 'object' && 'code' in error && error.code === '23505') {
    throw new TRPCError({ code: 'CONFLICT', message: 'You already have a project with this name.' })
  }
  throw error
}
