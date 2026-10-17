import { and, not, or } from '@prisma/orm-postgres/orm-client'
import { TRPCError } from '@trpc/server'
import { Temporal } from 'temporal-polyfill'

import { db } from '../../prisma'
import { protectedProcedure, router } from '../../trpc'
import {
  createProjectSchema,
  memberOptionsOutputSchema,
  memberOptionsSchema,
  projectDetailsSchema,
  projectIdSchema,
  projectListSchema,
  type ProjectMembersInput,
  updateProjectSchema
} from './project.schema'

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0]

export const projectRouter = router({
  create: protectedProcedure.input(createProjectSchema).mutation(async ({ ctx, input }) => {
    const userId = ctx.session.user.id
    if (input.members && ctx.session.user.role !== 'SUPERUSER')
      throw new TRPCError({ code: 'FORBIDDEN', message: 'Only administrators can choose initial project members.' })
    const assigned = input.members ?? [{ role: 'OWNER' as const, userId }]
    return db.transaction(async (tx) => {
      await validateMembers(tx, assigned)
      const project = await tx.orm.public.Project.select('id').create({ createdById: userId, name: input.name })
      await saveMembers(tx, project.id, assigned, userId)
      return { id: project.id }
    })
  }),
  delete: protectedProcedure.input(projectIdSchema).mutation(async ({ ctx, input }) => {
    const userId = ctx.session.user.id
    await db.transaction(async (tx) => {
      await requireProjectManager(tx, input.id, userId, ctx.session.user.role === 'SUPERUSER')
      const now = Temporal.Now.instant()
      await tx.orm.public.Project.where({ id: input.id }).updateAll({
        deletedAt: now,
        deletedById: userId,
        updatedAt: now,
        updatedById: userId
      })
    })
    return { success: true }
  }),
  details: protectedProcedure.input(projectIdSchema).query(async ({ ctx, input }) => {
    const project = await db.orm.public.Project.where((p) => and(p.id.eq(input.id), p.deletedAt.isNull()))
      .include('createdBy', (user) => user.select('id', 'name', 'email'))
      .include('updatedBy', (user) => user.select('id', 'name', 'email'))
      .include('deletedBy', (user) => user.select('id', 'name', 'email'))
      .first()
    if (!project || !(await canAccess(input.id, ctx.session.user.id, ctx.session.user.role === 'SUPERUSER')))
      throw new TRPCError({ code: 'NOT_FOUND', message: 'Project not found.' })
    const members = await db.orm.public.ProjectMember.where({ projectId: input.id })
      .include('user', (user) => user.select('name', 'email'))
      .include('invitedBy', (user) => user.select('id', 'name', 'email'))
      .orderBy([(m) => m.role.asc(), (m) => m.user.name.asc(), (m) => m.id.asc()])
      .all()
    return projectDetailsSchema.parse({
      members: members.map(({ user, ...member }) => ({ ...member, email: user?.email, name: user?.name })),
      project
    })
  }),
  list: protectedProcedure.query(async ({ ctx }) => {
    const superuser = ctx.session.user.role === 'SUPERUSER'
    const memberships = await db.orm.public.ProjectMember.where({ userId: ctx.session.user.id })
      .select('projectId', 'role')
      .all()
    if (!superuser && !memberships.length) return []
    const accessible = memberships.map((membership) => membership.projectId)
    const projects = await db.orm.public.Project.where((p) =>
      superuser ? p.deletedAt.isNull() : and(p.deletedAt.isNull(), p.id.in(accessible))
    )
      .select('id', 'name', 'active', 'createdAt', 'updatedAt')
      .orderBy([(p) => p.createdAt.desc(), (p) => p.id.asc()])
      .all()
    if (!projects.length) return []
    const members = await db.orm.public.ProjectMember.where((m) => m.projectId.in(projects.map((p) => p.id)))
      .select('projectId', 'userId', 'role')
      .include('user', (user) => user.select('name', 'email'))
      .orderBy([(m) => m.role.asc(), (m) => m.user.name.asc()])
      .all()
    const owned = new Set(memberships.filter((m) => m.role === 'OWNER').map((m) => m.projectId))
    return projectListSchema.parse(
      projects.map((project) => ({
        ...project,
        canManage: superuser || owned.has(project.id),
        members: members
          .filter((member) => member.projectId === project.id)
          .map(({ role, user, userId }) => ({ email: user?.email, name: user?.name, role, userId }))
      }))
    )
  }),
  memberOptions: protectedProcedure.input(memberOptionsSchema).query(async ({ ctx, input }) => {
    if (ctx.session.user.role !== 'SUPERUSER') {
      if (!input.projectId || !(await isOwner(input.projectId, ctx.session.user.id)))
        throw new TRPCError({ code: 'FORBIDDEN', message: 'Project owner access is required.' })
    }
    const memberIds = input.projectId
      ? (await db.orm.public.ProjectMember.where({ projectId: input.projectId }).select('userId').all()).map(
          (member) => member.userId
        )
      : []
    const users = await db.orm.public.User.where((u) =>
      memberIds.length ? or(u.locked.eq(false), u.id.in(memberIds)) : u.locked.eq(false)
    )
      .select('id', 'email', 'firstName', 'lastName')
      .orderBy([(u) => u.name.asc(), (u) => u.id.asc()])
      .all()
    return memberOptionsOutputSchema.parse(users)
  }),
  update: protectedProcedure.input(updateProjectSchema).mutation(async ({ ctx, input }) => {
    const userId = ctx.session.user.id
    await db.transaction(async (tx) => {
      await requireProjectManager(tx, input.id, userId, ctx.session.user.role === 'SUPERUSER')
      if (input.members) {
        await validateMembers(tx, input.members)
        await saveMembers(tx, input.id, input.members, userId)
      }
      await tx.orm.public.Project.where({ id: input.id }).updateAll({
        active: input.active,
        name: input.name,
        updatedAt: Temporal.Now.instant(),
        updatedById: userId
      })
    })
    return { success: true }
  })
})

async function canAccess(projectId: string, userId: string, superuser: boolean) {
  return superuser || (await db.orm.public.ProjectMember.where({ projectId, userId }).select('id').first()) !== null
}

async function isOwner(projectId: string, userId: string, orm: Transaction['orm'] | typeof db.orm = db.orm) {
  const project = await orm.public.Project.where((p) => and(p.id.eq(projectId), p.deletedAt.isNull()))
    .select('id')
    .first()
  if (!project) return false
  const owner = await orm.public.ProjectMember.where({ projectId, role: 'OWNER', userId }).select('id').first()
  return owner !== null
}

async function requireProjectManager(tx: Transaction, projectId: string, userId: string, superuser: boolean) {
  const project = await tx.orm.public.Project.where((p) => and(p.id.eq(projectId), p.deletedAt.isNull()))
    .select('id')
    .first()
  if (!project) throw new TRPCError({ code: 'NOT_FOUND', message: 'Project not found.' })
  if (!superuser && !(await isOwner(projectId, userId, tx.orm)))
    throw new TRPCError({ code: 'FORBIDDEN', message: 'Project owner access is required.' })
}

async function saveMembers(tx: Transaction, projectId: string, values: ProjectMembersInput, invitedById: string) {
  const userIds = values.map((value) => value.userId)
  await tx.orm.public.ProjectMember.where((m) => and(m.projectId.eq(projectId), not(m.userId.in(userIds)))).deleteAll()
  const existing = await tx.orm.public.ProjectMember.where({ projectId }).select('id', 'userId', 'role').all()
  for (const value of values) {
    const current = existing.find((member) => member.userId === value.userId)
    if (!current) {
      await tx.orm.public.ProjectMember.create({ invitedById, projectId, role: value.role, userId: value.userId })
    } else if (current.role !== value.role) {
      await tx.orm.public.ProjectMember.where({ id: current.id }).updateAll({
        role: value.role,
        updatedAt: Temporal.Now.instant()
      })
    }
  }
}

async function validateMembers(tx: Transaction, values: ProjectMembersInput) {
  const users = await tx.orm.public.User.where((u) => u.id.in(values.map((value) => value.userId)))
    .select('id')
    .all()
  if (users.length !== values.length)
    throw new TRPCError({ code: 'BAD_REQUEST', message: 'Select existing project members.' })
}
