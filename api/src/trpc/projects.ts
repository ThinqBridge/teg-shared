import type { PoolClient } from 'pg'

import { TRPCError } from '@trpc/server'
import { randomUUID } from 'node:crypto'
import { z } from 'zod'

import { protectedProcedure, router } from '.'

const member = z.object({ role: z.enum(['OWNER', 'USER']), userId: z.string().min(1).max(128) })
const name = z.string().trim().min(1).max(120)
const members = z
  .array(member)
  .min(1)
  .max(100)
  .refine((values) => values.some((value) => value.role === 'OWNER'), 'A project needs at least one owner.')
  .refine(
    (values) => new Set(values.map((value) => value.userId)).size === values.length,
    'A user can only be added once.'
  )
const identifier = z.object({ id: z.uuid() })
const auditUser = z.object({ email: z.string(), id: z.string(), name: z.string() }).nullable()
const project = z.object({
  active: z.boolean(),
  canManage: z.boolean(),
  createdAt: z.date(),
  id: z.string(),
  members: z.array(member.extend({ email: z.string(), name: z.string() })),
  name: z.string(),
  updatedAt: z.date()
})

export const projectsRouter = router({
  create: protectedProcedure.input(z.object({ members: members.optional(), name })).mutation(async ({ ctx, input }) => {
    const assigned = input.members ?? [{ role: 'OWNER' as const, userId: ctx.session.user.id }]
    if (input.members && ctx.session.user.role !== 'SUPERUSER')
      throw new TRPCError({ code: 'FORBIDDEN', message: 'Only administrators can choose initial project members.' })
    const client = await ctx.database.connect()
    try {
      await client.query('BEGIN')
      await validateMembers(client, assigned)
      const id = randomUUID()
      await client.query('INSERT INTO projects (id, name, created_by) VALUES ($1, $2, $3)', [
        id,
        input.name,
        ctx.session.user.id
      ])
      await saveMembers(client, id, assigned, ctx.session.user.id)
      await client.query('COMMIT')
      return { id }
    } catch (error) {
      await client.query('ROLLBACK')
      throw error
    } finally {
      client.release()
    }
  }),
  delete: protectedProcedure.input(identifier).mutation(async ({ ctx, input }) => {
    const client = await ctx.database.connect()
    try {
      await client.query('BEGIN')
      await requireProjectManager(client, input.id, ctx.session.user.id, ctx.session.user.role === 'SUPERUSER')
      await client.query(
        'UPDATE projects SET deleted_at = now(), deleted_by = $2, "updatedAt" = now(), updated_by = $2 WHERE id = $1',
        [input.id, ctx.session.user.id]
      )
      await client.query('COMMIT')
      return { success: true }
    } catch (error) {
      await client.query('ROLLBACK')
      throw error
    } finally {
      client.release()
    }
  }),
  details: protectedProcedure.input(identifier).query(async ({ ctx, input }) => {
    const result = await ctx.database.query(
      `SELECT p.id, p.name, p.active, p."createdAt", p."updatedAt", p.deleted_at AS "deletedAt",
      p.created_by AS "createdById", p.updated_by AS "updatedById", p.deleted_by AS "deletedById",
      json_build_object('id', creator.id, 'name', creator.name, 'email', creator.email) AS "createdBy",
      CASE WHEN updater.id IS NOT NULL THEN json_build_object('id', updater.id, 'name', updater.name, 'email', updater.email) END AS "updatedBy",
      CASE WHEN deleter.id IS NOT NULL THEN json_build_object('id', deleter.id, 'name', deleter.name, 'email', deleter.email) END AS "deletedBy"
      FROM projects p JOIN users creator ON creator.id = p.created_by
      LEFT JOIN users updater ON updater.id = p.updated_by LEFT JOIN users deleter ON deleter.id = p.deleted_by
      WHERE p.id = $1 AND p.deleted_at IS NULL AND ($3 OR EXISTS (SELECT 1 FROM project_members access WHERE access.project_id = p.id AND access.user_id = $2))`,
      [input.id, ctx.session.user.id, ctx.session.user.role === 'SUPERUSER']
    )
    if (!result.rowCount) throw new TRPCError({ code: 'NOT_FOUND', message: 'Project not found.' })
    const membership = await ctx.database.query(
      `SELECT m.id, m.project_id AS "projectId", m.user_id AS "userId", m.role, m."createdAt", m."updatedAt",
      m.joined_at AS "joinedAt", m.invited_by AS "invitedById", u.name, u.email,
      CASE WHEN inviter.id IS NOT NULL THEN json_build_object('id', inviter.id, 'name', inviter.name, 'email', inviter.email) END AS "invitedBy"
      FROM project_members m JOIN users u ON u.id = m.user_id LEFT JOIN users inviter ON inviter.id = m.invited_by
      WHERE m.project_id = $1 ORDER BY m.role, u.name, m.id`,
      [input.id]
    )
    return {
      members: z
        .array(
          member.extend({
            createdAt: z.date(),
            email: z.string(),
            id: z.string(),
            invitedBy: auditUser,
            invitedById: z.string().nullable(),
            joinedAt: z.date(),
            name: z.string(),
            projectId: z.string(),
            updatedAt: z.date()
          })
        )
        .parse(membership.rows),
      project: z
        .object({
          active: z.boolean(),
          createdAt: z.date(),
          createdBy: auditUser,
          createdById: z.string(),
          deletedAt: z.date().nullable(),
          deletedBy: auditUser,
          deletedById: z.string().nullable(),
          id: z.string(),
          name: z.string(),
          updatedAt: z.date(),
          updatedBy: auditUser,
          updatedById: z.string().nullable()
        })
        .parse(result.rows[0])
    }
  }),
  list: protectedProcedure.query(async ({ ctx }) => {
    const result = await ctx.database.query(
      `SELECT p.id, p.name, p.active, p."createdAt", p."updatedAt",
      ($2 OR EXISTS (SELECT 1 FROM project_members access WHERE access.project_id = p.id AND access.user_id = $1 AND access.role = 'OWNER')) AS "canManage",
      COALESCE((SELECT json_agg(json_build_object('userId', m.user_id, 'role', m.role, 'name', u.name, 'email', u.email) ORDER BY m.role, u.name) FROM project_members m JOIN users u ON u.id = m.user_id WHERE m.project_id = p.id), '[]'::json) AS members
      FROM projects p WHERE p.deleted_at IS NULL AND ($2 OR EXISTS (SELECT 1 FROM project_members access WHERE access.project_id = p.id AND access.user_id = $1)) ORDER BY p."createdAt" DESC, p.id`,
      [ctx.session.user.id, ctx.session.user.role === 'SUPERUSER']
    )
    return z.array(project).parse(result.rows)
  }),
  memberOptions: protectedProcedure
    .input(z.object({ projectId: z.uuid().optional() }))
    .query(async ({ ctx, input }) => {
      if (ctx.session.user.role !== 'SUPERUSER') {
        if (!input.projectId) throw new TRPCError({ code: 'FORBIDDEN', message: 'Project owner access is required.' })
        const access = await ctx.database.query(
          'SELECT p.id FROM projects p JOIN project_members m ON m.project_id = p.id WHERE p.id = $1 AND p.deleted_at IS NULL AND m.user_id = $2 AND m.role = $3',
          [input.projectId, ctx.session.user.id, 'OWNER']
        )
        if (!access.rowCount) throw new TRPCError({ code: 'FORBIDDEN', message: 'Project owner access is required.' })
      }
      const result = await ctx.database.query(
        'SELECT id, email, "firstName", "lastName" FROM users WHERE locked = false OR EXISTS (SELECT 1 FROM project_members m WHERE m.user_id = users.id AND m.project_id = $1) ORDER BY name, id',
        [input.projectId ?? null]
      )
      return z
        .array(z.object({ email: z.string(), firstName: z.string(), id: z.string(), lastName: z.string() }))
        .parse(result.rows)
    }),
  update: protectedProcedure
    .input(identifier.extend({ active: z.boolean(), members: members.optional(), name }))
    .mutation(async ({ ctx, input }) => {
      const client = await ctx.database.connect()
      try {
        await client.query('BEGIN')
        await requireProjectManager(client, input.id, ctx.session.user.id, ctx.session.user.role === 'SUPERUSER')
        if (input.members) {
          await validateMembers(client, input.members)
          await saveMembers(client, input.id, input.members, ctx.session.user.id)
        }
        await client.query(
          'UPDATE projects SET name = $2, active = $3, "updatedAt" = now(), updated_by = $4 WHERE id = $1',
          [input.id, input.name, input.active, ctx.session.user.id]
        )
        await client.query('COMMIT')
        return { success: true }
      } catch (error) {
        await client.query('ROLLBACK')
        throw error
      } finally {
        client.release()
      }
    })
})

async function requireProjectManager(client: PoolClient, id: string, userId: string, superuser: boolean) {
  const project = await client.query('SELECT id FROM projects WHERE id = $1 AND deleted_at IS NULL FOR UPDATE', [id])
  if (!project.rowCount) throw new TRPCError({ code: 'NOT_FOUND', message: 'Project not found.' })
  if (!superuser) {
    const access = await client.query(
      'SELECT id FROM project_members WHERE project_id = $1 AND user_id = $2 AND role = $3',
      [id, userId, 'OWNER']
    )
    if (!access.rowCount) throw new TRPCError({ code: 'FORBIDDEN', message: 'Project owner access is required.' })
  }
}

async function saveMembers(client: PoolClient, projectId: string, values: z.infer<typeof members>, invitedBy: string) {
  await client.query('DELETE FROM project_members WHERE project_id = $1 AND NOT (user_id = ANY($2::text[]))', [
    projectId,
    values.map((value) => value.userId)
  ])
  for (const value of values) {
    await client.query(
      'INSERT INTO project_members (id, project_id, user_id, role, invited_by) VALUES ($1, $2, $3, $4, $5) ON CONFLICT (project_id, user_id) DO UPDATE SET role = EXCLUDED.role, "updatedAt" = now()',
      [randomUUID(), projectId, value.userId, value.role, invitedBy]
    )
  }
}

async function validateMembers(client: PoolClient, values: z.infer<typeof members>) {
  const result = await client.query('SELECT id FROM users WHERE id = ANY($1::text[])', [
    values.map((value) => value.userId)
  ])
  if (result.rowCount !== values.length)
    throw new TRPCError({ code: 'BAD_REQUEST', message: 'Select existing project members.' })
}
